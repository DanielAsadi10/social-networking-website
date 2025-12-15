// global current session state
window.currentSession = {
  loggedIn: false,
  username: null,
  following: [],
};

// global message display
function showMessage(type, text) {
  const container = document.getElementById("globalMessage");
  if (!container) return;

  container.innerHTML = `
    <div class="alert alert-${type} alert-dismissible fade show" role="alert">
      ${text}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    </div>
  `;
}

// navbar - show username + hide Login/Register buttons
function updateUserUI(username) {
  const loginBtn = document.getElementById("loginBtn");
  const registerBtn = document.getElementById("registerBtn");
  const userMenu = document.getElementById("userMenu");
  const userNameSpan = document.getElementById("userName");

  if (loginBtn) loginBtn.classList.add("d-none");
  if (registerBtn) registerBtn.classList.add("d-none");
  if (userMenu) userMenu.classList.remove("d-none");
  if (userNameSpan) userNameSpan.textContent = username;
}

// reset navbar & main lists (feed, my posts, following list, recommended list)
function resetUserUI() {
  const loginBtn = document.getElementById("loginBtn");
  const registerBtn = document.getElementById("registerBtn");
  const userMenu = document.getElementById("userMenu");
  const userNameSpan = document.getElementById("userName");

  if (loginBtn) loginBtn.classList.remove("d-none");
  if (registerBtn) registerBtn.classList.remove("d-none");
  if (userMenu) userMenu.classList.add("d-none");
  if (userNameSpan) userNameSpan.textContent = "User";

  const feedList = document.getElementById("feedList");
  const myPostsList = document.getElementById("myPostsList");
  const followingList = document.getElementById("followingList");
  const recommendedList = document.getElementById("recommendedList");

  if (feedList) {
    feedList.innerHTML =
      "<li class='list-group-item'>Login to see your feed.</li>";
  }
  if (myPostsList) {
    myPostsList.innerHTML =
      "<li class='list-group-item text-muted'>Login to see your own posts.</li>";
  }
  if (followingList) {
    followingList.innerHTML =
      "<li class='list-group-item text-muted'>Login to see your following list.</li>";
  }
  if (recommendedList) {
    recommendedList.innerHTML =
      "<li class='list-group-item text-muted'>Login to see recommendations.</li>";
  }
}

// time-ago format
function timeAgo(dateInput) {
  const date = new Date(dateInput);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return "just now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute(s) ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour(s) ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day(s) ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month(s) ago`;

  const years = Math.floor(months / 12);
  return `${years} year(s) ago`;
}

// Check login status on page load - GET /M01074847/login
async function loginStatus() {
  try {
    const res = await fetch("/M01074847/login");
    const data = await res.json();

    if (data.loggedIn) {
      window.currentSession = {
        loggedIn: true,
        username: data.username,
        following: data.following || [],
      };
      updateUserUI(data.username);
      refreshAll();
    } else {
      window.currentSession = {
        loggedIn: false,
        username: null,
        following: [],
      };
      resetUserUI();
    }
  } catch (err) {
    console.error("Error checking login status:", err);
  }
}

// register new user - POST /M01074847/users
async function register() {
  const username = document.getElementById("registerUsername").value.trim();
  const password = document.getElementById("registerPassword").value.trim();

  if (!username || !password) {
    showMessage("warning", "Please fill in both username and password.");
    return;
  }

  try {
    const res = await fetch("/M01074847/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Registration failed.");
      return;
    }

    showMessage("success", data.message || "Registration successful.");
    // hide modal & reset form after successful registration
    const modalEl = document.getElementById("registerModal");
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      modal?.hide();
    }
    document.getElementById("registerForm")?.reset();
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error during registration.");
  }
}

// login - POST /M01074847/login
async function login() {
  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value.trim();

  if (!username || !password) {
    showMessage("warning", "Please fill in both username and password.");
    return;
  }

  try {
    const res = await fetch("/M01074847/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Login failed.");
      return;
    }

    showMessage("success", data.message || "Login successful.");

    await loginStatus();
    // hide modal & reset form after successful login
    const modalEl = document.getElementById("loginModal");
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      modal?.hide();
    }
    document.getElementById("loginForm")?.reset();
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error during login.");
  }
}

// logout - DELETE /M01074847/login
async function logout() {
  try {
    const res = await fetch("/M01074847/login", { method: "DELETE" });
    const data = await res.json();
    showMessage("info", data.message || "Logged out.");
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error during logout.");
  }
  // reset session state & UI
  window.currentSession = { loggedIn: false, username: null, following: [] };
  resetUserUI();

  // clear search input and search result on logout
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");
  if (searchInput) searchInput.value = "";
  if (searchResults) {
    searchResults.innerHTML =
      "<p class='text-muted'>Search for users or posts above.</p>";
  }
}

// create new post (text and image) - POST /M01074847/contents
async function createPost() {
  const content = document.getElementById("postContent").value.trim();
  const fileInput = document.getElementById("postImage");
  const file = fileInput?.files[0];

  if (!content && !file) {
    showMessage("warning", "Post cannot be empty.");
    return;
  }

  const formData = new FormData();
  formData.append("content", content);
  if (file) formData.append("uploadFile", file);

  try {
    const res = await fetch("/M01074847/contents", {
      method: "POST",
      body: formData,
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Could not create post.");
      return;
    }

    showMessage("success", data.message || "Post created.");
    // reset post form
    document.getElementById("postContent").value = "";
    if (fileInput) fileInput.value = "";

    refreshAll();
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error while creating post.");
  }
}

// refresh navbar & main sections
function refreshAll() {
  loadFeed();
  loadMyPosts();
  loadFollowingList();
  loadRecommendedList();
}

// load user feed - GET /M01074847/feed
async function loadFeed() {
  const feedList = document.getElementById("feedList");
  if (!feedList) return;

  try {
    const res = await fetch("/M01074847/feed");

    if (res.status === 401) {
      feedList.innerHTML =
        "<li class='list-group-item'>Login to see your feed.</li>";
      return;
    }

    const data = await res.json();
    const feed = data.feed || [];
    // empty feed
    if (!feed.length) {
      feedList.innerHTML =
        "<li class='list-group-item'>Your feed is empty. Follow users to see their posts.</li>";
      return;
    }

    feedList.innerHTML = "";
    // render each post
    feed.forEach((post) => {
      const isLiked = post.likes?.includes(window.currentSession.username); // check if current user liked this post

      const li = document.createElement("li");
      li.className = "list-group-item";
      // post content
      li.innerHTML = `
        <strong>${post.author}</strong>
        <small class="text-muted ms-2">${timeAgo(post.createdAt)}</small>
        <div>${post.content}</div>
        ${
          post.image
            ? `<img src="/uploads/${post.image}" class="img-fluid mt-2 rounded">`
            : ""
        }

        <button
          class="btn btn-sm ${
            isLiked ? "btn-danger" : "btn-outline-danger"
          } mt-2"
          onclick="${
            isLiked
              ? `unlikePost('${post._id}', this)`
              : `likePost('${post._id}', this)`
          }">
          ${isLiked ? "Unlike ❤️" : "Like ♡"}
        </button>
        <span class="ms-2">${post.likes?.length || 0} likes</span>

        <div class="mt-3">
          <strong>Comments:</strong>
          <ul class="list-group mt-2" id="comments-${post._id}">
            ${
              post.comments?.length
                ? post.comments
                    .map(
                      (c) => `
              <li class="list-group-item p-2">
                <strong>${c.user}</strong>
                <small class="text-muted ms-2">${timeAgo(c.createdAt)}</small>
                <div>${c.text}</div>
              </li>`
                    )
                    .join("")
                : `<li class="list-group-item p-2 text-muted">No comments yet</li>`
            }
          </ul>
          
          <div class="input-group mt-2">
            <input id="commentInput-${
              post._id
            }" class="form-control" placeholder="Add a comment.">
            <button class="btn btn-primary btn-sm mt-1" onclick="addComment('${
              post._id
            }')">Post</button>
          </div>
        </div>
      `;

      feedList.appendChild(li);
    });
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error while loading feed.");
  }
}

// load following list - GET /M01074847/login
async function loadFollowingList() {
  const list = document.getElementById("followingList");
  if (!list) return;

  try {
    const res = await fetch("/M01074847/login");
    const data = await res.json();

    if (!data.loggedIn) {
      list.innerHTML = `<li class="list-group-item text-muted">Login to see your following list.</li>`;
      return;
    }

    const following = data.following || [];

    window.currentSession.loggedIn = true;
    window.currentSession.username = data.username;
    window.currentSession.following = following;

    if (!following.length) {
      list.innerHTML = `<li class="list-group-item text-muted">You are not following anyone yet.</li>`;
      return;
    }

    list.innerHTML = "";
    // render each followed user
    following.forEach((u) => {
      const li = document.createElement("li");
      li.className =
        "list-group-item d-flex justify-content-between align-items-center";
      // unfollow button for following list
      li.innerHTML = `
        <span>${u}</span>
        <button class="btn btn-sm btn-outline-danger" onclick="unfollowUser('${u}', this)">
          Unfollow
        </button>
      `;

      list.appendChild(li);
    });
  } catch (err) {
    console.error(err);
    list.innerHTML = `<li class="list-group-item text-danger">Error loading following list.</li>`;
  }
}

// load recommended users to follow (following list of the people I follow) - GET /M01074847/users
async function loadRecommendedList() {
  const container = document.getElementById("recommendedList");
  if (!container) return;

  // not logged in
  if (!window.currentSession.loggedIn) {
    container.innerHTML = `
      <li class="list-group-item text-muted">Login to see recommendations.</li>
    `;
    return;
  }

  const myUsername = window.currentSession.username;
  const myFollowing = window.currentSession.following || [];

  // if user follows nobody, there will be no recommendations
  if (!myFollowing.length) {
    container.innerHTML = `
      <li class="list-group-item text-muted">Follow users to get recommendations.</li>
    `;
    return;
  }

  try {
    // load the followings of the people I follow into allUsers array
    const response = await fetch("/M01074847/users");
    const allUsersData = await response.json();
    const allUsers = allUsersData.users || [];

    const userRecords = {};
    for (const u of allUsers) userRecords[u.username] = u;

    const recommended = new Set(); // use Set to avoid duplicates

    // for each person I follow, add their followings
    for (const followedUser of myFollowing) {
      const record = await fetch(`/M01074847/login`);
      await record.json();

      const followedUserData = userRecords[followedUser];
      if (!followedUserData) continue;

      const theirFollowing = followedUserData.following || [];

      theirFollowing.forEach((u) => {
        if (u !== myUsername && !myFollowing.includes(u)) {
          recommended.add(u);
        }
      });
    }

    const recList = [...recommended]; // convert Set to Array

    if (!recList.length) {
      container.innerHTML = `
        <li class="list-group-item text-muted">No recommendations found.</li>
      `;
      return;
    }

    // render recommended users
    container.innerHTML = "";

    recList.forEach((u) => {
      const li = document.createElement("li");
      li.className =
        "list-group-item d-flex justify-content-between align-items-center";

      // follow button for recommended list
      li.innerHTML = `
        <span>${u}</span>
        <button class="btn btn-primary btn-sm mt-1" onclick="followUser('${u}', this)">
          Follow
        </button>
      `;

      container.appendChild(li);
    });
  } catch (err) {
    console.error(err);
    container.innerHTML = `
      <li class="list-group-item text-danger">Error loading recommendations.</li>
    `;
  }
}

// load current user posts into My Posts section - GET /M01074847/my-posts
async function loadMyPosts() {
  const list = document.getElementById("myPostsList");
  if (!list) return;

  try {
    const res = await fetch("/M01074847/my-posts");
    if (res.status === 401) {
      list.innerHTML =
        "<li class='list-group-item'>Login to see your posts.</li>";
      return;
    }

    const data = await res.json();
    const posts = data.posts || [];

    if (!posts.length) {
      list.innerHTML =
        "<li class='list-group-item'>You have not posted anything yet.</li>";
      return;
    }

    list.innerHTML = "";
    // render each post
    posts.forEach((p) => {
      const li = document.createElement("li");
      li.className = "list-group-item";
      li.innerHTML = `
        <strong>${p.author}</strong>
        <small class="text-muted ms-2">${timeAgo(p.createdAt)}</small>
        <div>${p.content}</div>
        ${
          p.image
            ? `<img src="/uploads/${p.image}" class="img-fluid mt-2 rounded">`
            : ""
        }
      `;
      list.appendChild(li);
    });
  } catch (err) {
    console.error(err);
    list.innerHTML =
      "<li class='list-group-item text-danger'>Error loading your posts.</li>";
  }
}

// render Follow / Unfollow button based on current session's following list
function renderUserButton(username) {
  const isFollowed =
    window.currentSession?.following?.includes(username) || false;

  if (isFollowed) {
    return `
      <button class="btn btn-sm btn-secondary" onclick="unfollowUser('${username}', this)">
        Unfollow
      </button>
    `;
  }
  return `
    <button class="btn btn-sm btn-outline-primary" onclick="followUser('${username}', this)">
      Follow
    </button>
  `;
}

// search for users and posts - GET /M01074847/users?q=... & GET /M01074847/contents?q=...
async function handleSearch(event) {
  event.preventDefault();

  const input = document.getElementById("searchInput");
  const resultsContainer = document.getElementById("searchResults");
  const query = input.value.trim();

  if (!query) {
    resultsContainer.innerHTML =
      "<p class='text-muted'>Enter a search term.</p>";
    return;
  }

  try {
    const [usersRes, postsRes] = await Promise.all([
      fetch(`/M01074847/users?q=${encodeURIComponent(query)}`),
      fetch(`/M01074847/contents?q=${encodeURIComponent(query)}`),
    ]);

    const usersData = await usersRes.json();
    const postsData = await postsRes.json();

    const users = usersData.users || [];
    const posts = postsData.contents || [];

    let html = "<h6>Users</h6>";

    if (!users.length) {
      html += "<p class='text-muted'>No users found.</p>";
    } else {
      html += "<ul class='list-group mb-3'>";
      users.forEach((u) => {
        html += `
          <li class="list-group-item d-flex justify-content-between align-items-center">
            <span>${u.username}</span>
            ${renderUserButton(u.username)}
          </li>`;
      });
      html += "</ul>";
    }

    html += "<h6>Posts</h6>";

    if (!posts.length) {
      html += "<p class='text-muted'>No posts found.</p>";
    } else {
      html += "<ul class='list-group'>";
      posts.forEach((p) => {
        html += `
          <li class="list-group-item">
            <strong>${p.author}</strong>
            <small class="text-muted ms-2">${new Date(
              p.createdAt
            ).toLocaleString()}</small>
            <div>${p.content}</div>
          </li>`;
      });
      html += "</ul>";
    }

    resultsContainer.innerHTML = html;
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error during search.");
  }
}

// follow user - POST /M01074847/follow
async function followUser(username, btnElement) {
  try {
    const res = await fetch("/M01074847/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernameToFollow: username }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Could not follow user.");
      return;
    }

    window.currentSession.following = data.following || [];
    showMessage("success", data.message);

    btnElement.classList.remove("btn-outline-primary");
    btnElement.classList.add("btn-secondary");
    btnElement.textContent = "Unfollow";
    btnElement.setAttribute("onclick", `unfollowUser('${username}', this)`);

    refreshAll();
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error");
  }
}

// unfollow user - DELETE /M01074847/follow
async function unfollowUser(username, btnElement) {
  try {
    const res = await fetch("/M01074847/follow", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernameToUnfollow: username }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Could not unfollow.");
      return;
    }

    window.currentSession.following = data.following || [];
    showMessage("info", data.message);

    btnElement.classList.remove("btn-secondary");
    btnElement.classList.add("btn-outline-primary");
    btnElement.textContent = "Follow";
    btnElement.setAttribute("onclick", `followUser('${username}', this)`);

    refreshAll();
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error");
  }
}

// like post - POST /M01074847/like
async function likePost(postId, btnElement) {
  try {
    const res = await fetch("/M01074847/like", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Could not like post.");
      return;
    }

    showMessage("success", data.message);

    btnElement.classList.remove("btn-outline-danger");
    btnElement.classList.add("btn-danger");
    btnElement.textContent = "Unlike ❤️";
    btnElement.setAttribute("onclick", `unlikePost('${postId}', this)`);

    const likeCountSpan = btnElement.nextElementSibling;
    likeCountSpan.textContent = `${data.likes.length} likes`;
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error while liking.");
  }
}

// unlike post - DELETE /M01074847/like
async function unlikePost(postId, btnElement) {
  try {
    const res = await fetch("/M01074847/like", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Could not unlike post.");
      return;
    }

    showMessage("info", data.message);

    btnElement.classList.remove("btn-danger");
    btnElement.classList.add("btn-outline-danger");
    btnElement.textContent = "Like ♡";
    btnElement.setAttribute("onclick", `likePost('${postId}', this)`);

    const likeCountSpan = btnElement.nextElementSibling;
    likeCountSpan.textContent = `${data.likes.length} likes`;
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error while unliking.");
  }
}

// add comment to post - POST /M01074847/comment
async function addComment(postId) {
  const input = document.getElementById(`commentInput-${postId}`);
  if (!input) return;

  const text = input.value.trim();
  if (!text) return;

  try {
    const res = await fetch("/M01074847/comment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId, text }),
    });

    const data = await res.json();

    if (!res.ok) {
      showMessage("danger", data.error || "Could not add comment.");
      return;
    }

    input.value = "";
    loadFeed(); // reload so the new comment appears
  } catch (err) {
    console.error(err);
    showMessage("danger", "Network error while commenting.");
  }
}

// load Real Madrid fixtures - GET /M01074847/football/fixtures
async function loadFixtures() {
  const container = document.getElementById("fixturesList");
  if (!container) return;

  container.innerHTML = "Loading fixtures...";

  try {
    const res = await fetch("/M01074847/football/fixtures");
    const data = await res.json();

    if (!res.ok) {
      container.innerHTML =
        "<p class='text-danger'>Error loading fixtures.</p>";
      return;
    }

    const fixtures = data.fixtures || [];

    if (!fixtures.length) {
      container.innerHTML = "<p class='text-muted'>No fixtures found.</p>";
      return;
    }

    // Clear previous content
    container.innerHTML = "";

    // Display only the next 5 fixtures
    fixtures.slice(0, 5).forEach((match) => {
      const home = match.homeTeam?.name || "Home";
      const away = match.awayTeam?.name || "Away";
      const date = new Date(match.utcDate).toLocaleString();

      const div = document.createElement("div");
      div.className = "border-bottom py-2";

      div.innerHTML = `
        <strong>${home}</strong> vs <strong>${away}</strong><br>
        <small class="text-muted">${date}</small>
      `;

      container.appendChild(div);
    });
  } catch (err) {
    console.error(err);
    container.innerHTML = "<p class='text-danger'>Error loading fixtures.</p>";
  }
}

// load LaLiga standings - GET /M01074847/football/standings
async function loadStandings() {
  const container = document.getElementById("standingsList");
  if (!container) return;

  container.innerHTML = "Loading LaLiga standings...";

  try {
    const res = await fetch("/M01074847/football/standings");
    const data = await res.json();

    if (!res.ok) {
      container.innerHTML =
        "<p class='text-danger'>Error loading standings.</p>";
      return;
    }

    const standings = data.standings || [];

    if (!standings.length) {
      container.innerHTML =
        "<p class='text-muted'>No standings data available.</p>";
      return;
    }

    container.innerHTML = `
      <table class="table table-sm mb-0">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th class="text-end">Pts</th>
          </tr>
        </thead>
        <tbody>
          ${standings
            .map(
              (t) => `
              <tr>
                <td>${t.position}</td>
                <td>${t.teamName}</td>
                <td class="text-end">${t.points}</td>
              </tr>
            `
            )
            .join("")}
        </tbody>
      </table>
    `;
  } catch (err) {
    console.error(err);
    container.innerHTML = "<p class='text-danger'>Error loading standings.</p>";
  }
}

// On DOM load
document.addEventListener("DOMContentLoaded", () => {
  loginStatus();
  loadFixtures();
  loadStandings();

  // reload standings when tab clicked
  document
    .getElementById("standings-tab")
    .addEventListener("click", loadStandings);

  const standingsTab = document.getElementById("standings-tab");
  if (standingsTab) {
    standingsTab.addEventListener("click", loadStandings);
  }

  const searchForm = document.getElementById("searchForm");
  if (searchForm) {
    searchForm.addEventListener("submit", handleSearch);
  }
});
