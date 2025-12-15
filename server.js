import dotenv from "dotenv";
dotenv.config(); // load .env variables

import express from "express";
import session from "express-session";
import path from "path";
import { fileURLToPath } from "url";

import fileUpload from "express-fileupload"; // for image upload
import { v4 as uuidv4 } from "uuid"; // for filenames
import { MongoClient, ObjectId } from "mongodb"; // MongoDB driver

const __filename = fileURLToPath(import.meta.url); 
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 8080;

// enable file uploads
app.use(fileUpload());

// MongoDB setup
const MONGO_URL = process.env.MONGO_URL || "mongodb://127.0.0.1:27017";
const DB_NAME = process.env.DB_NAME || "M01074847_social_network";

let db;
let usersCollection;
let contentsCollection;

// connect to MongoDB
MongoClient.connect(MONGO_URL)
  .then((client) => {
    console.log("Connected to MongoDB");
    db = client.db(DB_NAME);
    usersCollection = db.collection("users");
    contentsCollection = db.collection("contents");
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
  });

// parse JSON bodies
app.use(express.json());

// session management
app.use(
  session({
    secret: "secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false },
  })
);

// static files
app.use("/public", express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "public/uploads")));

// single-page front end
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// helper for protected routes
function requireLogin(req, res, next) {
  if (!req.session || !req.session.username) {
    return res.status(401).json({ error: "You must be logged in." });
  }
  next();
}

// --- POST /M01074847/users | register new user --- //
app.post("/M01074847/users", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  try {
    const existing = await usersCollection.findOne({ username });
    if (existing) {
      return res.status(409).json({ error: "Username already taken." });
    }

    const newUser = {
      username,
      password,
      following: [],
    };

    await usersCollection.insertOne(newUser);

    res.status(201).json({
      message: "Registration successful.",
      username,
    });
  } catch (err) {
    console.error("Error registering user:", err);
    res.status(500).json({ error: "Server error during registration." });
  }
});

// --- GET /M01074847/users?q=... | search for users --- //
app.get("/M01074847/users", async (req, res) => {
  const q = req.query.q || "";
  const regex = new RegExp(q, "i"); // case-insensitive search

  try {
    const users = await usersCollection
      .find({ username: { $regex: regex } }, { projection: { password: 0 } })
      .limit(10)
      .toArray();

    res.json({ users });
  } catch (err) {
    console.error("Error searching users:", err);
    res.status(500).json({ error: "Server error while searching users." });
  }
});

// --- GET /M01074847/login | login status --- //
app.get("/M01074847/login", async (req, res) => {
  if (!req.session || !req.session.username) {
    return res.json({ loggedIn: false });
  }

  const user = await usersCollection.findOne(
    { username: req.session.username },
    { projection: { following: 1, _id: 0 } }
  );

  res.json({
    loggedIn: true,
    username: req.session.username,
    following: user?.following || [],
  });
});

// --- POST /M01074847/login | perform login --- //
app.post("/M01074847/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  try {
    const user = await usersCollection.findOne({ username, password });
    if (!user) {
      return res.status(401).json({ error: "Invalid username or password." });
    }

    req.session.username = user.username;

    res.json({
      message: "Login successful.",
      username: user.username,
    });
  } catch (err) {
    console.error("Error during login:", err);
    res.status(500).json({ error: "Server error during login." });
  }
});

// --- DELETE /M01074847/login | logout --- //
app.delete("/M01074847/login", (req, res) => {
  if (!req.session) {
    return res.json({ message: "Already logged out." });
  }

  req.session.destroy((err) => {
    if (err) {
      console.error("Error destroying session:", err);
      return res.status(500).json({ error: "Could not log out." });
    }
    res.json({ message: "Logged out successfully." });
  });
});

// --- POST /M01074847/contents | create post (text + image) --- //
app.post("/M01074847/contents", requireLogin, async (req, res) => {
  try {
    const author = req.session.username;
    const content = req.body.content?.trim() || "";

    if (!content && (!req.files || !req.files.uploadFile)) {
      return res.status(400).json({ error: "Post cannot be empty." });
    }

    let imageFilename = null;

    if (req.files && req.files.uploadFile) {
      const imageFile = req.files.uploadFile;
      const ext = path.extname(imageFile.name) || ".jpg";
      imageFilename = `${uuidv4()}${ext}`;

      const uploadPath = path.join(__dirname, "public", "uploads", imageFilename);
      await imageFile.mv(uploadPath);
    }

    const newPost = {
      author,
      content,
      image: imageFilename,
      createdAt: new Date(),
      likes: [],
      comments: [],
    };

    const result = await contentsCollection.insertOne(newPost);
    newPost._id = result.insertedId.toString();

    res.status(201).json({
      message: "Post created.",
      post: newPost,
    });
  } catch (err) {
    console.error("Error creating post:", err);
    res.status(500).json({ error: "Server error while creating post." });
  }
});

// --- GET /M01074847/contents?q=... | search posts --- //
app.get("/M01074847/contents", async (req, res) => {
  const q = req.query.q || "";
  const regex = new RegExp(q, "i");

  try {
    const contents = await contentsCollection
      .find({
        $or: [{ content: { $regex: regex } }, { author: { $regex: regex } }],
      })
      .sort({ createdAt: -1 })
      .limit(10)
      .toArray();

    contents.forEach((c) => (c._id = c._id.toString()));
    res.json({ contents });
  } catch (err) {
    console.error("Error searching posts:", err);
    res.status(500).json({ error: "Server error while searching posts." });
  }
});

// --- GET /M01074847/my-posts | posts created by logged-in user --- //
app.get("/M01074847/my-posts", requireLogin, async (req, res) => {
  const username = req.session.username;

  try {
    const posts = await contentsCollection
      .find({ author: username })
      .sort({ createdAt: -1 })
      .toArray();

    posts.forEach((p) => (p._id = p._id.toString()));
    res.json({ posts });
  } catch (err) {
    console.error("Error loading my posts:", err);
    res.status(500).json({ error: "Server error while loading my posts." });
  }
});


// --- POST /M01074847/follow | follow user --- //
app.post("/M01074847/follow", requireLogin, async (req, res) => {
  const currentUsername = req.session.username;
  const { usernameToFollow } = req.body;

  if (!usernameToFollow) {
    return res.status(400).json({ error: "usernameToFollow is required." });
  }
  if (usernameToFollow === currentUsername) {
    return res.status(400).json({ error: "You cannot follow yourself." });
  }

  try {
    const userToFollow = await usersCollection.findOne({ username: usernameToFollow });
    if (!userToFollow) {
      return res.status(404).json({ error: "User to follow not found." });
    }

    await usersCollection.updateOne(
      { username: currentUsername },
      { $addToSet: { following: usernameToFollow } }
    );

    const updatedUser = await usersCollection.findOne(
      { username: currentUsername },
      { projection: { following: 1 } }
    );

    res.json({
      message: `You are now following ${usernameToFollow}.`,
      following: updatedUser.following,
    });
  } catch (err) {
    console.error("Error following user:", err);
    res.status(500).json({ error: "Server error while following user." });
  }
});

// --- DELETE /M01074847/follow | unfollow user --- //
app.delete("/M01074847/follow", requireLogin, async (req, res) => {
  const currentUsername = req.session.username;
  const { usernameToUnfollow } = req.body;

  if (!usernameToUnfollow) {
    return res.status(400).json({ error: "usernameToUnfollow is required." });
  }

  try {
    await usersCollection.updateOne(
      { username: currentUsername },
      { $pull: { following: usernameToUnfollow } }
    );

    const updatedUser = await usersCollection.findOne(
      { username: currentUsername },
      { projection: { following: 1 } }
    );

    res.json({
      message: `You have unfollowed ${usernameToUnfollow}.`,
      following: updatedUser.following,
    });
  } catch (err) {
    console.error("Error unfollowing user:", err);
    res.status(500).json({ error: "Server error while unfollowing user." });
  }
});

// --- POST /M01074847/like | like a post --- //
app.post("/M01074847/like", requireLogin, async (req, res) => {
  const { postId } = req.body;
  const username = req.session.username;

  if (!postId) {
    return res.status(400).json({ error: "postId is required." });
  }

  try {
    await contentsCollection.updateOne(
      { _id: new ObjectId(postId) },
      { $addToSet: { likes: username } }
    );

    const updated = await contentsCollection.findOne(
      { _id: new ObjectId(postId) },
      { projection: { likes: 1 } }
    );

    res.json({
      message: "Post liked.",
      likes: updated.likes || [],
    });
  } catch (err) {
    console.error("Error liking post:", err);
    res.status(500).json({ error: "Server error while liking post." });
  }
});

// DELETE /M01074847/like | unlike a post --- //
app.delete("/M01074847/like", requireLogin, async (req, res) => {
  const { postId } = req.body;
  const username = req.session.username;

  if (!postId) {
    return res.status(400).json({ error: "postId is required." });
  }

  try {
    await contentsCollection.updateOne(
      { _id: new ObjectId(postId) },
      { $pull: { likes: username } }
    );

    const updated = await contentsCollection.findOne(
      { _id: new ObjectId(postId) },
      { projection: { likes: 1 } }
    );

    res.json({
      message: "Post unliked.",
      likes: updated.likes || [],
    });
  } catch (err) {
    console.error("Error unliking post:", err);
    res.status(500).json({ error: "Server error while unliking post." });
  }
});

// --- POST /M01074847/comment | add a comment to a post --- //
app.post("/M01074847/comment", requireLogin, async (req, res) => {
  const { postId, text } = req.body;
  const username = req.session.username;

  if (!postId || !text || !text.trim()) {
    return res.status(400).json({ error: "postId and text are required." });
  }

  const commentObj = {
    user: username,
    text: text.trim(),
    createdAt: new Date(),
  };

  try {
    await contentsCollection.updateOne(
      { _id: new ObjectId(postId) },
      { $push: { comments: commentObj } }
    );

    res.json({
      message: "Comment added.",
      comment: commentObj,
    });
  } catch (err) {
    console.error("Error adding comment:", err);
    res.status(500).json({ error: "Server error while adding comment." });
  }
});

// --- GET /M01074847/feed | posts from followed users --- //
app.get("/M01074847/feed", requireLogin, async (req, res) => {
  const currentUsername = req.session.username;

  try {
    const currentUser = await usersCollection.findOne({ username: currentUsername });
    const following = currentUser?.following || [];

    if (!following.length) {
      return res.json({ feed: [] });
    }

    const feedPosts = await contentsCollection
      .find({ author: { $in: following } })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();

    feedPosts.forEach((p) => (p._id = p._id.toString()));

    res.json({ feed: feedPosts });
  } catch (err) {
    console.error("Error getting feed:", err);
    res.status(500).json({ error: "Server error while getting feed." });
  }
});

// --- GET /M01074847/football/fixtures | football-api - fixtures --- //
app.get("/M01074847/football/fixtures", async (req, res) => {
  try {
    const response = await fetch(
      "https://api.football-data.org/v4/teams/86/matches?status=SCHEDULED",
      {
        headers: {
          "X-Auth-Token": process.env.FOOTBALL_API_KEY || "5e6bc854378e456781b8a9fa9723ced0",
        },
      }
    );

    if (!response.ok) {
      return res.status(500).json({ error: "Failed to fetch external API." });
    }

    const data = await response.json();
    res.json({
      message: "Upcoming Real Madrid matches",
      fixtures: data.matches,
    });
  } catch (err) {
    console.error("Football API error:", err);
    res.status(500).json({ error: "Football API error" });
  }
});

// --- GET /M01074847/football/standings | football-api - standings --- //
app.get("/M01074847/football/standings", async (req, res) => {
  try {
    const response = await fetch(
      "https://api.football-data.org/v4/competitions/PD/standings",
      {
        headers: {
          "X-Auth-Token": "5e6bc854378e456781b8a9fa9723ced0",
        },
      }
    );

    if (!response.ok) {
      return res
        .status(500)
        .json({ error: "Failed to fetch standings from external API." });
    }

    const data = await response.json();

    // Standings table
    const standingsTable = data.standings?.[0]?.table || [];

    const formatted = standingsTable.map((row) => ({
      position: row.position,
      teamName: row.team?.name ?? "Unknown",
      points: row.points,
    }));

    res.json({ standings: formatted });

  } catch (err) {
    console.error("Standings Error:", err);
    res.status(500).json({ error: "Failed to load standings." });
  }
});

// start server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Front end: http://localhost:${PORT}/`);
});
