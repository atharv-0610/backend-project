(() => {
  const CONFIG = {
    apiBase: "/api/v1",
    defaultLimit: 50,
    fallbackThumbnail: "/thumbnails/big-buck-bunny.svg",
  };

  const STORAGE_KEYS = {
    accessToken: "vt_access_token",
    refreshToken: "vt_refresh_token",
  };

  const TAB_META = {
    auth: ["Authentication", "Register, log in, refresh tokens, and manage your session."],
    profile: ["Profile & Channels", "Edit your account, upload images, look up channels, and check watch history."],
    videos: ["Videos", "Browse, publish, play, update, like, and comment on videos."],
    subscriptions: ["Subscriptions", "Browse channels you subscribe to, view their profiles, and watch their latest videos."],
    tweets: ["Tweets", "Post short updates, edit/delete them, and toggle likes."],
    playlists: ["Playlists", "Organize videos into playlists and manage items."],
    dashboard: ["Dashboard", "Inspect channel analytics and manage all uploaded videos."],
  };

  const state = {
    accessToken: localStorage.getItem(STORAGE_KEYS.accessToken) || "",
    refreshToken: localStorage.getItem(STORAGE_KEYS.refreshToken) || "",
    user: null,
    selectedVideo: null,
    selectedChannel: null,
    subsActiveChannel: null,
    selectedPlaylistId: null,
  };

  const $ = (id) => document.getElementById(id);

  function safeUrl(url) {
    if (!url || typeof url !== "string") return "";
    try {
      const parsed = new URL(url, window.location.origin);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = String(value);
      else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else {
        node.setAttribute(key, String(value));
      }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
      if (child === null || child === undefined || child === false) continue;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function toast(message, kind = "ok") {
    const item = el("div", { class: `toast ${kind}`, text: message });
    $("toast-container").appendChild(item);
    setTimeout(() => item.remove(), 3800);
  }

  function setTokens(accessToken, refreshToken) {
    state.accessToken = accessToken || "";
    state.refreshToken = refreshToken || "";
    if (state.accessToken) localStorage.setItem(STORAGE_KEYS.accessToken, state.accessToken);
    else localStorage.removeItem(STORAGE_KEYS.accessToken);
    if (state.refreshToken) localStorage.setItem(STORAGE_KEYS.refreshToken, state.refreshToken);
    else localStorage.removeItem(STORAGE_KEYS.refreshToken);
    renderSession();
  }

  function logInspector(method, path, status, durationMs, payload) {
    $("inspector-meta").textContent = `${method} ${path}  →  ${status}  (${durationMs} ms)`;
    $("inspector-output").textContent = JSON.stringify(payload, null, 2);
  }

  async function api(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const url = path.startsWith("http") || path.startsWith(CONFIG.apiBase)
      ? path
      : `${CONFIG.apiBase}${path}`;
    const headers = { ...(options.headers || {}) };
    if (state.accessToken) {
      headers.Authorization = `Bearer ${state.accessToken}`;
    }

    let body = options.body;
    if (body && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }

    const start = performance.now();
    const res = await fetch(url, {
      method,
      headers,
      body,
      credentials: "same-origin",
    });
    const durationMs = Math.round(performance.now() - start);

    let payload = null;
    const text = await res.text();
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { raw: text };
    }

    logInspector(method, url, res.status, durationMs, payload);

    if (!res.ok) {
      const msg = payload?.message || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return payload;
  }

  // Dynamic helper to toggle like on video ("v"), comment ("c"), or tweet ("t")
  async function toggleLike(type, id) {
    const res = await api(`/likes/toggle/${type}/${id}`, { method: "POST" });
    toast(res.message);
    return res;
  }

  function switchTab(tab) {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tab}`);
    });
    const [title, subtitle] = TAB_META[tab] || TAB_META.auth;
    $("page-title").textContent = title;
    $("page-subtitle").textContent = subtitle;
  }

  function renderSession() {
    const box = $("session-box");
    const details = $("auth-session-details");
    const topLogout = $("topbar-logout-btn");
    clear(box);

    if (state.user) {
      const avatar = safeUrl(state.user.avatar);
      if (avatar) box.appendChild(el("img", { src: avatar, alt: state.user.username || "avatar" }));
      box.appendChild(
        el("div", {}, [
          el("div", { text: state.user.fullName || state.user.username }),
          el("div", { class: "tiny muted", text: `@${state.user.username}` }),
        ])
      );
      details.textContent = `Signed in as ${state.user.fullName} (@${state.user.username}) · ID: ${state.user._id}`;
      topLogout.classList.remove("hidden");
    } else if (state.accessToken) {
      box.appendChild(el("span", { class: "muted", text: "Token saved (loading user...)" }));
      details.textContent = "Access token found in browser storage.";
      topLogout.classList.remove("hidden");
    } else {
      box.appendChild(el("span", { class: "muted", text: "Not logged in" }));
      details.textContent = "No active session stored.";
      topLogout.classList.add("hidden");
    }

    renderProfileHero();
  }

  function renderProfileHero() {
    const user = state.user;
    const coverImg = $("profile-cover");
    const avatarImg = $("profile-avatar");
    if (!user) {
      $("profile-fullname").textContent = "Sign in to view your profile";
      $("profile-handle").textContent = "@—";
      $("profile-id").textContent = "";
      coverImg.classList.add("hidden");
      avatarImg.classList.add("hidden");
      return;
    }

    $("profile-fullname").textContent = user.fullName || "";
    $("profile-handle").textContent = `@${user.username} · ${user.email}`;
    $("profile-id").textContent = `ID: ${user._id}`;

    const coverUrl = safeUrl(user.coverImage);
    if (coverUrl) {
      coverImg.src = coverUrl;
      coverImg.classList.remove("hidden");
    } else {
      coverImg.classList.add("hidden");
    }

    const avatarUrl = safeUrl(user.avatar);
    if (avatarUrl) {
      avatarImg.src = avatarUrl;
      avatarImg.classList.remove("hidden");
    } else {
      avatarImg.classList.add("hidden");
    }

    const updateForm = $("update-account-form");
    if (updateForm) {
      updateForm.elements.fullName.value = user.fullName || "";
      updateForm.elements.email.value = user.email || "";
    }
  }

  async function checkHealth() {
    const badge = $("health-badge");
    try {
      await api("/api/v1/healthcheck");
      badge.textContent = "API Online";
      badge.className = "status-pill status-ok";
    } catch {
      badge.textContent = "API Offline";
      badge.className = "status-pill status-err";
    }
  }

  async function fetchCurrentUser(silent = false) {
    if (!state.accessToken) {
      state.user = null;
      renderSession();
      return null;
    }
    try {
      const res = await api("/api/v1/users/current-user");
      state.user = res.data;
      renderSession();
      if (!silent) toast("Profile loaded");
      return res.data;
    } catch (err) {
      state.user = null;
      if (!silent) toast(err.message, "err");
      renderSession();
      return null;
    }
  }

  async function handleLogout() {
    try {
      if (state.accessToken) {
        await api("/api/v1/users/logout", { method: "POST" });
      }
      toast("Logged out");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      state.user = null;
      setTokens("", "");
    }
  }

  function formatDuration(seconds) {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return "";
    const total = Math.round(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
  }

  function formatViews(views) {
    const n = Number(views) || 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M views`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K views`;
    return `${n} view${n === 1 ? "" : "s"}`;
  }

  function formatRelativeDate(iso) {
    if (!iso) return "";
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
  }

  function buildVideoCard(video, onOpen) {
    const thumb = safeUrl(video.thumbnail);
    const ownerObj = typeof video.owner === "object" && video.owner ? video.owner : null;
    const ownerName = ownerObj ? ownerObj.fullName || ownerObj.username : "";
    const ownerAvatar = ownerObj ? safeUrl(ownerObj.avatar) : "";
    const duration = formatDuration(video.duration);

    return el("article", { class: "video-card" }, [
      el("div", { class: "thumb-wrap", onClick: () => onOpen(video._id) }, [
        thumb
          ? el("img", {
              class: "video-thumb",
              src: thumb,
              alt: video.title || "Video thumbnail",
              onError: (e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = CONFIG.fallbackThumbnail;
              },
            })
          : el("div", { class: "video-thumb" }),
        duration ? el("span", { class: "duration-badge", text: duration }) : null,
      ]),
      el("div", { class: "video-card-body" }, [
        ownerAvatar
          ? el("img", { class: "avatar-sm", src: ownerAvatar, alt: ownerName || "Channel" })
          : el("div", { class: "avatar-sm" }),
        el("div", { class: "video-card-text" }, [
          el("h4", {
            class: "video-card-title",
            text: video.title || "Untitled",
            onClick: () => onOpen(video._id),
          }),
          ownerName ? el("div", { class: "muted tiny", text: ownerName }) : null,
          el("div", {
            class: "muted tiny",
            text: [formatViews(video.views), formatRelativeDate(video.createdAt)]
              .filter(Boolean)
              .join(" · "),
          }),
        ]),
      ]),
    ]);
  }

  async function loadVideos(params = {}) {
    const query = new URLSearchParams({ limit: String(CONFIG.defaultLimit) });
    for (const [k, v] of Object.entries(params)) {
      if (v) query.set(k, v);
    }
    const qs = query.toString();
    const res = await api(`/videos${qs ? `?${qs}` : ""}`);
    const videos = res.data?.videos || [];
    const grid = $("videos-grid");
    clear(grid);
    if (!videos.length) {
      grid.appendChild(
        el("p", {
          class: "muted small",
          text: "No published videos yet. Run `npm run seed` in your terminal to add 8 sample videos, or publish one below.",
        })
      );
      return;
    }
    for (const video of videos) {
      grid.appendChild(buildVideoCard(video, openVideoDetail));
    }
  }

  async function openVideoDetail(videoId) {
    try {
      const res = await api(`/api/v1/videos/${videoId}`);
      const video = res.data;
      state.selectedVideo = video;
      switchTab("videos");
      $("selected-video-id").textContent = video._id;
      $("video-detail-empty").classList.add("hidden");
      $("video-detail-content").classList.remove("hidden");

      const player = $("detail-video-player");
      const errBox = $("detail-video-error");
      const directLink = $("detail-video-direct-link");
      const src = safeUrl(video.videoFile);
      errBox.textContent = "";
      errBox.classList.add("hidden");
      if (src) {
        directLink.href = src;
        directLink.classList.remove("hidden");
      } else {
        directLink.classList.add("hidden");
      }
      player.pause();
      player.dataset.triedFallback = "";
      player.src = src;
      player.poster = safeUrl(video.thumbnail);
      player.load();
      $("detail-video-title").textContent = video.title || "";
      $("detail-video-desc").textContent = video.description || "";
      $("detail-video-meta").textContent = `${video.views ?? 0} views · ${video.isPublished ? "Published" : "Unpublished"} · Owner: ${
        video.owner?.username ? `@${video.owner.username}` : video.owner || "—"
      }`;

      await renderChannelBar(video);
      await loadComments(video._id);
      $("video-detail-card").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      toast(err.message, "err");
    }
  }

  function updateSubscribeButton(channel, isOwner) {
    const btn = $("detail-subscribe-btn");
    const subsEl = $("detail-owner-subs");
    if (!channel) {
      btn.textContent = "Subscribe";
      btn.classList.remove("subscribed");
      btn.disabled = true;
      subsEl.textContent = "—";
      return;
    }
    const count = Number(channel.subscribersCount) || 0;
    subsEl.textContent = `@${channel.username} · ${count} subscriber${count === 1 ? "" : "s"}`;
    if (isOwner) {
      btn.textContent = "Your channel";
      btn.classList.remove("subscribed");
      btn.disabled = true;
      return;
    }
    btn.disabled = false;
    if (channel.isSubscribed) {
      btn.textContent = "Subscribed";
      btn.classList.add("subscribed");
    } else {
      btn.textContent = "Subscribe";
      btn.classList.remove("subscribed");
    }
  }

  async function renderChannelBar(video) {
    const ownerObj = typeof video.owner === "object" && video.owner ? video.owner : null;
    const ownerId = ownerObj?._id || (typeof video.owner === "string" ? video.owner : "");
    const isOwner = Boolean(state.user?._id && ownerId && state.user._id === ownerId);

    $("toggle-publish-btn").classList.toggle("hidden", !isOwner);
    $("delete-video-btn").classList.toggle("hidden", !isOwner);
    $("owner-update-section").classList.toggle("hidden", !isOwner);

    const avatarEl = $("detail-owner-avatar");
    const avatarUrl = safeUrl(ownerObj?.avatar);
    if (avatarUrl) {
      avatarEl.src = avatarUrl;
      avatarEl.classList.remove("hidden");
      avatarEl.style.cursor = ownerObj?.username ? "pointer" : "default";
      avatarEl.onclick = ownerObj?.username
        ? () => openChannelProfileInSubscriptions(ownerObj.username)
        : null;
    } else {
      avatarEl.classList.add("hidden");
      avatarEl.onclick = null;
    }
    const nameEl = $("detail-owner-name");
    nameEl.textContent = ownerObj?.fullName || ownerObj?.username || "Creator";
    nameEl.style.cursor = ownerObj?.username ? "pointer" : "default";
    nameEl.onclick = ownerObj?.username
      ? () => openChannelProfileInSubscriptions(ownerObj.username)
      : null;
    state.selectedChannel = null;

    if (!ownerObj?.username) {
      updateSubscribeButton(null, isOwner);
      return;
    }
    try {
      const chRes = await api(`/api/v1/users/c/${encodeURIComponent(ownerObj.username)}`);
      state.selectedChannel = chRes.data;
      updateSubscribeButton(state.selectedChannel, isOwner);
    } catch {
      updateSubscribeButton({ _id: ownerId, username: ownerObj.username, subscribersCount: 0, isSubscribed: false }, isOwner);
    }
  }

  async function loadComments(videoId) {
    if (!videoId) return;
    const res = await api(`/api/v1/comments/${videoId}`);
    const comments = res.data?.docs || [];
    const list = $("comments-list");
    clear(list);
    if (!comments.length) {
      list.appendChild(el("p", { class: "muted small", text: "No comments yet." }));
      return;
    }
    for (const c of comments) {
      list.appendChild(
        el("div", { class: "item-row" }, [
          el("div", { class: "stack" }, [
            el("strong", { class: "small", text: c.owner?.username ? `@${c.owner.username}` : "User" }),
            el("span", { class: "small", text: c.content }),
          ]),
          el("div", { class: "btn-group" }, [
            el("button", {
              class: "btn btn-ghost btn-sm",
              type: "button",
              text: "Like",
              onClick: async () => {
                try {
                  await toggleLike("c", c._id);
                } catch (err) {
                  toast(err.message, "err");
                }
              },
            }),
            el("button", {
              class: "btn btn-ghost btn-sm",
              type: "button",
              text: "Edit",
              onClick: async () => {
                const updated = prompt("Update comment:", c.content);
                if (!updated || !updated.trim()) return;
                try {
                  await api(`/api/v1/comments/c/${c._id}`, {
                    method: "PATCH",
                    body: { content: updated.trim() },
                  });
                  toast("Comment updated");
                  await loadComments(videoId);
                } catch (err) {
                  toast(err.message, "err");
                }
              },
            }),
            el("button", {
              class: "btn btn-danger btn-sm",
              type: "button",
              text: "Delete",
              onClick: async () => {
                try {
                  await api(`/api/v1/comments/c/${c._id}`, { method: "DELETE" });
                  toast("Comment deleted");
                  await loadComments(videoId);
                } catch (err) {
                  toast(err.message, "err");
                }
              },
            }),
          ]),
        ])
      );
    }
  }

  async function loadTweets(userIdInput) {
    const userId = (userIdInput || state.user?._id || "").trim();
    if (!userId) {
      toast("Log in or enter a User ID first", "err");
      return;
    }
    const res = await api(`/api/v1/tweets/user/${userId}`);
    const tweets = res.data || [];
    const list = $("tweets-list");
    clear(list);
    if (!tweets.length) {
      list.appendChild(el("p", { class: "muted small", text: "No tweets found for this user." }));
      return;
    }
    for (const t of tweets) {
      list.appendChild(
        el("div", { class: "item-row" }, [
          el("div", { class: "stack" }, [
            el("strong", { class: "small", text: t.owner?.username ? `@${t.owner.username}` : userId }),
            el("span", { text: t.content }),
            el("span", { class: "mono muted tiny", text: new Date(t.createdAt).toLocaleString() }),
          ]),
          el("div", { class: "btn-group" }, [
            el("button", {
              class: "btn btn-ghost btn-sm",
              type: "button",
              text: "Like",
              onClick: async () => {
                try {
                  await toggleLike("t", t._id);
                } catch (err) {
                  toast(err.message, "err");
                }
              },
            }),
            el("button", {
              class: "btn btn-ghost btn-sm",
              type: "button",
              text: "Edit",
              onClick: async () => {
                const updated = prompt("Update tweet:", t.content);
                if (!updated || !updated.trim()) return;
                try {
                  await api(`/api/v1/tweets/${t._id}`, {
                    method: "PATCH",
                    body: { content: updated.trim() },
                  });
                  toast("Tweet updated");
                  await loadTweets(userId);
                } catch (err) {
                  toast(err.message, "err");
                }
              },
            }),
            el("button", {
              class: "btn btn-danger btn-sm",
              type: "button",
              text: "Delete",
              onClick: async () => {
                try {
                  await api(`/api/v1/tweets/${t._id}`, { method: "DELETE" });
                  toast("Tweet deleted");
                  await loadTweets(userId);
                } catch (err) {
                  toast(err.message, "err");
                }
              },
            }),
          ]),
        ])
      );
    }
  }

  async function loadPlaylists(userIdInput) {
    const userId = (userIdInput || state.user?._id || "").trim();
    if (!userId) {
      toast("Log in or enter a User ID first", "err");
      return;
    }
    const res = await api(`/api/v1/playlist/user/${userId}`);
    const playlists = res.data || [];
    const list = $("playlists-list");
    clear(list);
    if (!playlists.length) {
      list.appendChild(el("p", { class: "muted small", text: "No playlists found." }));
      return;
    }
    for (const p of playlists) {
      list.appendChild(
        el("div", { class: "item-row" }, [
          el("div", {}, [
            el("strong", { text: p.name }),
            el("p", { class: "muted small", text: p.description }),
            el("span", { class: "mono muted tiny", text: `${p.videos?.length || 0} videos · ID: ${p._id}` }),
          ]),
          el("button", {
            class: "btn btn-ghost btn-sm",
            type: "button",
            text: "Open",
            onClick: () => openPlaylistDetail(p._id),
          }),
        ])
      );
    }
  }

  async function openPlaylistDetail(playlistId) {
    try {
      const res = await api(`/api/v1/playlist/${playlistId}`);
      const p = res.data;
      state.selectedPlaylistId = p._id;
      $("playlist-detail-card").classList.remove("hidden");
      $("playlist-detail-name").textContent = p.name;
      $("playlist-detail-id").textContent = p._id;
      $("playlist-detail-desc").textContent = p.description;
      const updateForm = $("update-playlist-form");
      updateForm.elements.name.value = p.name;
      updateForm.elements.description.value = p.description;

      const list = $("playlist-videos-list");
      clear(list);
      const videos = p.videos || [];
      if (!videos.length) {
        list.appendChild(el("p", { class: "muted small", text: "No videos in this playlist yet." }));
        return;
      }
      for (const v of videos) {
        const vidId = typeof v === "object" ? v._id : v;
        const vidTitle = typeof v === "object" ? v.title : vidId;
        list.appendChild(
          el("div", { class: "item-row" }, [
            el("div", {}, [
              el("strong", { class: "small", text: vidTitle }),
              el("p", { class: "mono muted tiny", text: `ID: ${vidId}` }),
            ]),
            el("div", { class: "btn-group" }, [
              el("button", {
                class: "btn btn-ghost btn-sm",
                type: "button",
                text: "Play",
                onClick: () => openVideoDetail(vidId),
              }),
              el("button", {
                class: "btn btn-danger btn-sm",
                type: "button",
                text: "Remove",
                onClick: async () => {
                  try {
                    await api(`/api/v1/playlist/${p._id}/video/${vidId}`, { method: "DELETE" });
                    toast("Video removed from playlist");
                    await openPlaylistDetail(p._id);
                  } catch (err) {
                    toast(err.message, "err");
                  }
                },
              }),
            ]),
          ])
        );
      }
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function loadDashboard() {
    try {
      const [statsRes, videosRes] = await Promise.all([
        api("/api/v1/dashboard/stats"),
        api("/api/v1/dashboard/videos"),
      ]);
      const stats = statsRes.data || {};
      $("stat-videos").textContent = String(stats.totalVideos ?? 0);
      $("stat-views").textContent = String(stats.totalViews ?? 0);
      $("stat-subscribers").textContent = String(stats.totalSubscribers ?? 0);
      $("stat-likes").textContent = String(stats.totalLikes ?? 0);

      const list = $("dashboard-videos-list");
      clear(list);
      const videos = videosRes.data || [];
      if (!videos.length) {
        list.appendChild(el("p", { class: "muted small", text: "You haven't uploaded any videos yet." }));
        return;
      }
      for (const v of videos) {
        list.appendChild(
          el("div", { class: "item-row" }, [
            el("div", {}, [
              el("div", { class: "btn-group" }, [
                el("strong", { text: v.title }),
                el("span", {
                  class: `badge ${v.isPublished ? "badge-pub" : "badge-draft"}`,
                  text: v.isPublished ? "Published" : "Draft",
                }),
              ]),
              el("p", { class: "muted tiny", text: `${v.views ?? 0} views · ID: ${v._id}` }),
            ]),
            el("div", { class: "btn-group" }, [
              el("button", {
                class: "btn btn-ghost btn-sm",
                type: "button",
                text: "Open",
                onClick: () => openVideoDetail(v._id),
              }),
              el("button", {
                class: "btn btn-ghost btn-sm",
                type: "button",
                text: v.isPublished ? "Unpublish" : "Publish",
                onClick: async () => {
                  try {
                    await api(`/api/v1/videos/toggle/publish/${v._id}`, { method: "PATCH" });
                    toast("Publish status updated");
                    await loadDashboard();
                  } catch (err) {
                    toast(err.message, "err");
                  }
                },
              }),
              el("button", {
                class: "btn btn-danger btn-sm",
                type: "button",
                text: "Delete",
                onClick: async () => {
                  if (!confirm(`Delete "${v.title}"?`)) return;
                  try {
                    await api(`/api/v1/videos/${v._id}`, { method: "DELETE" });
                    toast("Video deleted");
                    await loadDashboard();
                  } catch (err) {
                    toast(err.message, "err");
                  }
                },
              }),
            ]),
          ])
        );
      }
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function openChannelProfileInSubscriptions(username) {
    if (!username) return;
    switchTab("subscriptions");
    try {
      const chRes = await api(`/api/v1/users/c/${encodeURIComponent(username)}`);
      const ch = chRes.data;
      state.subsActiveChannel = ch;
      const isOwner = Boolean(state.user?._id && ch._id && state.user._id === ch._id);

      const card = $("subs-channel-detail");
      card.classList.remove("hidden");
      const cover = $("subs-profile-cover");
      const coverUrl = safeUrl(ch.coverImage);
      if (coverUrl) {
        cover.src = coverUrl;
        cover.classList.remove("hidden");
      } else {
        cover.classList.add("hidden");
      }
      const avatar = $("subs-profile-avatar");
      const avatarUrl = safeUrl(ch.avatar);
      if (avatarUrl) {
        avatar.src = avatarUrl;
        avatar.classList.remove("hidden");
      } else {
        avatar.classList.add("hidden");
      }
      $("subs-profile-name").textContent = ch.fullName || ch.username;
      $("subs-profile-meta").textContent = `@${ch.username} · ${ch.subscribersCount ?? 0} subscribers · ${ch.channelsSubscribedToCount ?? 0} following`;

      const toggleBtn = $("subs-profile-toggle-btn");
      if (isOwner) {
        toggleBtn.textContent = "Your channel";
        toggleBtn.classList.remove("subscribed");
        toggleBtn.disabled = true;
      } else {
        toggleBtn.disabled = false;
        toggleBtn.textContent = ch.isSubscribed ? "Subscribed" : "Subscribe";
        toggleBtn.classList.toggle("subscribed", Boolean(ch.isSubscribed));
      }

      const vidGrid = $("subs-profile-videos");
      clear(vidGrid);
      const vidRes = await api(`/videos?userId=${encodeURIComponent(ch._id)}&limit=${CONFIG.defaultLimit}`);
      const videos = vidRes.data?.videos || [];
      if (!videos.length) {
        vidGrid.appendChild(el("p", { class: "muted small", text: "This channel has no published videos yet." }));
      } else {
        for (const v of videos) vidGrid.appendChild(buildVideoCard(v, openVideoDetail));
      }
      card.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function loadSubscriptionsTab() {
    if (!state.user?._id) {
      $("subs-channels-grid").replaceChildren(el("p", { class: "muted small", text: "Log in to see your subscribed channels." }));
      $("subs-feed-grid").replaceChildren(el("p", { class: "muted small", text: "Log in to load videos from your subscriptions." }));
      $("subs-feed-count").textContent = "";
      return;
    }

    const channelsGrid = $("subs-channels-grid");
    const feedGrid = $("subs-feed-grid");
    const countEl = $("subs-feed-count");
    clear(channelsGrid);
    clear(feedGrid);

    try {
      const subRes = await api(`/api/v1/subscriptions/u/${state.user._id}`);
      const rows = (subRes.data || []).filter((r) => r.channel && r.channel._id);

      if (!rows.length) {
        channelsGrid.appendChild(
          el("p", {
            class: "muted small",
            text: "You haven't subscribed to any channels yet. Open a video and click Subscribe.",
          })
        );
        feedGrid.appendChild(
          el("p", {
            class: "muted small",
            text: "Videos from channels you subscribe to will appear here.",
          })
        );
        countEl.textContent = "0 videos";
        return;
      }

      for (const r of rows) {
        const ch = r.channel;
        const avatar = safeUrl(ch.avatar);
        channelsGrid.appendChild(
          el("article", { class: "channel-card" }, [
            el("div", { class: "channel-card-head" }, [
              avatar
                ? el("img", { class: "avatar-sm", src: avatar, alt: ch.username || "channel" })
                : el("div", { class: "avatar-sm" }),
              el("div", {}, [
                el("strong", { class: "small", text: ch.fullName || ch.username }),
                el("span", { class: "muted tiny", text: `@${ch.username}` }),
              ]),
            ]),
            el("div", { class: "btn-group" }, [
              el("button", {
                class: "btn btn-ghost btn-sm",
                type: "button",
                text: "View Profile",
                onClick: () => openChannelProfileInSubscriptions(ch.username),
              }),
              el("button", {
                class: "btn btn-subscribe subscribed btn-sm",
                type: "button",
                text: "Subscribed",
                onClick: async () => {
                  try {
                    const toggleRes = await api(`/api/v1/subscriptions/c/${ch._id}`, { method: "POST" });
                    toast(toggleRes.message);
                    if (state.subsActiveChannel?._id === ch._id) {
                      state.subsActiveChannel = null;
                      $("subs-channel-detail").classList.add("hidden");
                    }
                    await loadSubscriptionsTab();
                  } catch (err) {
                    toast(err.message, "err");
                  }
                },
              }),
            ]),
          ])
        );
      }

      const feedResults = await Promise.all(
        rows.map((r) =>
          api(`/videos?userId=${encodeURIComponent(r.channel._id)}&limit=${CONFIG.defaultLimit}`).catch(() => ({
            data: { videos: [] },
          }))
        )
      );
      const allVideos = feedResults
        .flatMap((res) => res.data?.videos || [])
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      countEl.textContent = `${allVideos.length} video${allVideos.length === 1 ? "" : "s"} from ${rows.length} channel${rows.length === 1 ? "" : "s"}`;
      if (!allVideos.length) {
        feedGrid.appendChild(
          el("p", { class: "muted small", text: "Your subscribed channels have no published videos yet." })
        );
        return;
      }
      for (const v of allVideos) {
        feedGrid.appendChild(buildVideoCard(v, openVideoDetail));
      }
    } catch (err) {
      toast(err.message, "err");
    }
  }

  // Navigation
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
      if (tab === "videos" && state.accessToken) loadVideos().catch(() => {});
      if (tab === "subscriptions" && state.user) loadSubscriptionsTab();
      if (tab === "dashboard" && state.accessToken) loadDashboard();
      if (tab === "tweets" && state.user) loadTweets(state.user._id).catch(() => {});
      if (tab === "playlists" && state.user) loadPlaylists(state.user._id).catch(() => {});
    });
  });

  $("refresh-subscriptions-btn").addEventListener("click", () => loadSubscriptionsTab());
  $("subs-profile-close-btn").addEventListener("click", () => {
    state.subsActiveChannel = null;
    $("subs-channel-detail").classList.add("hidden");
  });
  $("subs-profile-toggle-btn").addEventListener("click", async () => {
    const ch = state.subsActiveChannel;
    if (!ch?._id) return;
    try {
      const res = await api(`/api/v1/subscriptions/c/${ch._id}`, { method: "POST" });
      toast(res.message);
      await openChannelProfileInSubscriptions(ch.username);
      await loadSubscriptionsTab();
    } catch (err) {
      toast(err.message, "err");
    }
  });

  // Inspector controls
  $("toggle-inspector-btn").addEventListener("click", () => {
    $("inspector-drawer").classList.toggle("hidden");
  });
  $("close-inspector-btn").addEventListener("click", () => {
    $("inspector-drawer").classList.add("hidden");
  });
  $("clear-inspector-btn").addEventListener("click", () => {
    $("inspector-meta").textContent = "Cleared";
    $("inspector-output").textContent = "{}";
  });

  $("check-health-btn").addEventListener("click", checkHealth);

  // Auth handlers
  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const identifier = form.elements.identifier.value.trim();
    const password = form.elements.password.value;
    const body = identifier.includes("@")
      ? { email: identifier, password }
      : { username: identifier, password };
    try {
      const res = await api("/api/v1/users/login", { method: "POST", body });
      state.user = res.data.user;
      setTokens(res.data.accessToken, res.data.refreshToken);
      form.reset();
      toast("Logged in successfully");
      switchTab("profile");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector("button[type='submit']");
    btn.disabled = true;
    try {
      const fd = new FormData(form);
      await api("/api/v1/users/register", { method: "POST", body: fd });
      toast("Account registered! Now log in.");
      form.reset();
    } catch (err) {
      toast(err.message, "err");
    } finally {
      btn.disabled = false;
    }
  });

  $("refresh-token-btn").addEventListener("click", async () => {
    if (!state.refreshToken) {
      toast("No refresh token saved — please log in", "err");
      return;
    }
    try {
      const res = await api("/api/v1/users/refresh-token", {
        method: "POST",
        body: { refreshToken: state.refreshToken },
      });
      setTokens(res.data.accessToken, res.data.refreshToken);
      toast("Access token refreshed");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("load-current-user-btn").addEventListener("click", () => fetchCurrentUser(false));
  $("reload-profile-btn").addEventListener("click", () => fetchCurrentUser(false));
  $("logout-btn").addEventListener("click", handleLogout);
  $("topbar-logout-btn").addEventListener("click", handleLogout);

  // Profile handlers
  $("update-account-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const res = await api("/api/v1/users/update-account", {
        method: "PATCH",
        body: {
          fullName: form.elements.fullName.value.trim(),
          email: form.elements.email.value.trim(),
        },
      });
      state.user = res.data;
      renderSession();
      toast("Account details updated");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("change-password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api("/api/v1/users/change-password", {
        method: "POST",
        body: {
          oldPassword: form.elements.oldPassword.value,
          newPassword: form.elements.newPassword.value,
        },
      });
      form.reset();
      toast("Password changed successfully");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("update-avatar-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const res = await api("/api/v1/users/avatar", { method: "PATCH", body: new FormData(form) });
      state.user = res.data;
      renderSession();
      form.reset();
      toast("Avatar updated");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("update-cover-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const res = await api("/api/v1/users/cover-image", { method: "PATCH", body: new FormData(form) });
      state.user = res.data;
      renderSession();
      form.reset();
      toast("Cover image updated");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("channel-lookup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = e.currentTarget.elements.username.value.trim();
    const out = $("channel-result");
    clear(out);
    try {
      const res = await api(`/api/v1/users/c/${encodeURIComponent(username)}`);
      const ch = res.data;
      const avatar = safeUrl(ch.avatar);
      out.appendChild(
        el("div", { class: "item-row" }, [
          el("div", { class: "btn-group" }, [
            avatar ? el("img", { class: "avatar-sm", src: avatar, alt: ch.username }) : null,
            el("div", {}, [
              el("strong", { text: ch.fullName }),
              el("p", { class: "muted tiny", text: `@${ch.username} · ${ch.subscribersCount} subscribers · ${ch.channelsSubscribedToCount} following` }),
              el("p", { class: "mono muted tiny", text: `ID: ${ch._id}` }),
            ]),
          ]),
          el("button", {
            class: `btn btn-sm ${ch.isSubscribed ? "btn-ghost" : "btn-primary"}`,
            type: "button",
            text: ch.isSubscribed ? "Unsubscribe" : "Subscribe",
            onClick: async () => {
              try {
                const subRes = await api(`/api/v1/subscriptions/c/${ch._id}`, { method: "POST" });
                toast(subRes.message);
                $("channel-lookup-form").dispatchEvent(new Event("submit"));
              } catch (err) {
                toast(err.message, "err");
              }
            },
          }),
        ])
      );
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("load-subscribers-btn").addEventListener("click", async () => {
    if (!state.user) return toast("Log in first", "err");
    const list = $("subscriptions-list");
    clear(list);
    try {
      const res = await api(`/api/v1/subscriptions/c/${state.user._id}`);
      const rows = res.data || [];
      if (!rows.length) return list.appendChild(el("p", { class: "muted small", text: "No subscribers yet." }));
      for (const r of rows) {
        const u = r.subscriber || {};
        list.appendChild(el("div", { class: "item-row" }, [
          el("span", { text: `${u.fullName || "User"} (@${u.username || "—"})` }),
        ]));
      }
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("load-subscribed-btn").addEventListener("click", async () => {
    if (!state.user) return toast("Log in first", "err");
    const list = $("subscriptions-list");
    clear(list);
    try {
      const res = await api(`/api/v1/subscriptions/u/${state.user._id}`);
      const rows = res.data || [];
      if (!rows.length) return list.appendChild(el("p", { class: "muted small", text: "Not following any channels yet." }));
      for (const r of rows) {
        const u = r.channel || {};
        list.appendChild(el("div", { class: "item-row" }, [
          el("span", { text: `${u.fullName || "Channel"} (@${u.username || "—"})` }),
        ]));
      }
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("load-history-btn").addEventListener("click", async () => {
    const grid = $("history-list");
    clear(grid);
    try {
      const res = await api("/api/v1/users/history");
      const items = res.data || [];
      if (!items.length) return grid.appendChild(el("p", { class: "muted small", text: "Watch history is empty." }));
      for (const v of items) {
        grid.appendChild(buildVideoCard(v, openVideoDetail));
      }
    } catch (err) {
      toast(err.message, "err");
    }
  });

  // Video handlers
  $("refresh-videos-btn").addEventListener("click", () => loadVideos().catch((err) => toast(err.message, "err")));

  document.querySelectorAll("#video-chips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#video-chips .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      const params = {};
      if (chip.dataset.mine === "true" && state.user?._id) {
        params.userId = state.user._id;
      } else {
        if (chip.dataset.sortBy) params.sortBy = chip.dataset.sortBy;
        if (chip.dataset.sortType) params.sortType = chip.dataset.sortType;
      }
      const q = $("video-filter-form").elements.query.value.trim();
      if (q) params.query = q;
      loadVideos(params).catch((err) => toast(err.message, "err"));
    });
  });

  $("video-filter-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    loadVideos({
      query: form.elements.query.value.trim(),
      sortBy: form.elements.sortBy.value,
      sortType: form.elements.sortType.value,
    }).catch((err) => toast(err.message, "err"));
  });

  $("load-liked-videos-btn").addEventListener("click", async () => {
    const section = $("liked-videos-section");
    const grid = $("liked-videos-grid");
    clear(grid);
    try {
      const res = await api("/api/v1/likes/videos");
      const items = res.data || [];
      section.classList.remove("hidden");
      if (!items.length) return grid.appendChild(el("p", { class: "muted small", text: "No liked videos yet." }));
      for (const v of items) grid.appendChild(buildVideoCard(v, openVideoDetail));
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("publish-video-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector("button[type='submit']");
    btn.disabled = true;
    try {
      await api("/api/v1/videos", { method: "POST", body: new FormData(form) });
      form.reset();
      toast("Video published successfully");
      await loadVideos();
    } catch (err) {
      toast(err.message, "err");
    } finally {
      btn.disabled = false;
    }
  });

  $("detail-video-player").addEventListener("loadedmetadata", () => {
    const player = $("detail-video-player");
    if (!state.selectedVideo || !Number.isFinite(player.duration)) return;
    const v = state.selectedVideo;
    $("detail-video-meta").textContent = `${formatDuration(player.duration)} · ${v.views ?? 0} views · ${
      v.isPublished ? "Published" : "Unpublished"
    } · Owner: ${v.owner?.username ? `@${v.owner.username}` : v.owner || "—"}`;
  });

  $("detail-video-player").addEventListener("error", () => {
    const player = $("detail-video-player");
    const currentSrc = player.currentSrc || player.src || "";
    if (!player.dataset.triedFallback && currentSrc) {
      let altSrc = "";
      if (currentSrc.includes(",f_webm/") && currentSrc.includes(".webm")) {
        altSrc = currentSrc.replace(",f_webm/", "/").replace(/\.webm(\?|$)/, ".mp4$1");
      } else if (currentSrc.includes("f_webm/") && currentSrc.includes(".webm")) {
        altSrc = currentSrc.replace("f_webm/", "").replace(/\.webm(\?|$)/, ".mp4$1");
      } else if (currentSrc.includes(".webm")) {
        altSrc = currentSrc.replace(/\.webm(\?|$)/, ".mp4$1");
      } else if (currentSrc.includes(".mp4")) {
        altSrc = currentSrc.replace(/\.mp4(\?|$)/, ".webm$1");
      }
      if (altSrc && altSrc !== currentSrc) {
        player.dataset.triedFallback = "1";
        player.src = safeUrl(altSrc);
        player.load();
        return;
      }
    }
    const errBox = $("detail-video-error");
    const code = player.error?.code;
    const reasons = {
      1: "Playback was aborted.",
      2: "Network error — the video URL could not be reached.",
      3: "Video decoding failed (codec issue).",
      4: "Video format/codec not supported here. If you are using VS Code Simple Browser, open http://localhost:8000 in Chrome or Edge.",
    };
    errBox.textContent = reasons[code] || "Could not load video stream. Click 'Open Video URL' to test it directly.";
    errBox.classList.remove("hidden");
  });

  $("detail-subscribe-btn").addEventListener("click", async () => {
    const channel = state.selectedChannel;
    if (!channel?._id) return;
    const btn = $("detail-subscribe-btn");
    btn.disabled = true;
    try {
      const res = await api(`/api/v1/subscriptions/c/${channel._id}`, { method: "POST" });
      const nowSubscribed = Boolean(res.data?.isSubscribed);
      channel.isSubscribed = nowSubscribed;
      const currentCount = Number(channel.subscribersCount) || 0;
      channel.subscribersCount = Math.max(0, currentCount + (nowSubscribed ? 1 : -1));
      updateSubscribeButton(channel, false);
      toast(res.message);
      loadSubscriptionsTab().catch(() => {});
    } catch (err) {
      btn.disabled = false;
      toast(err.message, "err");
    }
  });

  $("toggle-video-like-btn").addEventListener("click", async () => {
    if (!state.selectedVideo) return;
    try {
      await toggleLike("v", state.selectedVideo._id);
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("toggle-publish-btn").addEventListener("click", async () => {
    if (!state.selectedVideo) return;
    try {
      const res = await api(`/api/v1/videos/toggle/publish/${state.selectedVideo._id}`, { method: "PATCH" });
      toast(res.message);
      await openVideoDetail(state.selectedVideo._id);
      await loadVideos();
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("delete-video-btn").addEventListener("click", async () => {
    if (!state.selectedVideo) return;
    if (!confirm(`Delete "${state.selectedVideo.title}"?`)) return;
    try {
      await api(`/api/v1/videos/${state.selectedVideo._id}`, { method: "DELETE" });
      state.selectedVideo = null;
      $("video-detail-content").classList.add("hidden");
      $("video-detail-empty").classList.remove("hidden");
      $("selected-video-id").textContent = "None selected";
      toast("Video deleted");
      await loadVideos();
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("update-video-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedVideo) return;
    const form = e.currentTarget;
    const fd = new FormData();
    if (form.elements.title.value.trim()) fd.append("title", form.elements.title.value.trim());
    if (form.elements.description.value.trim()) fd.append("description", form.elements.description.value.trim());
    if (form.elements.thumbnail.files[0]) fd.append("thumbnail", form.elements.thumbnail.files[0]);
    try {
      await api(`/api/v1/videos/${state.selectedVideo._id}`, { method: "PATCH", body: fd });
      form.reset();
      toast("Video updated");
      await openVideoDetail(state.selectedVideo._id);
      await loadVideos();
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("reload-comments-btn").addEventListener("click", () => {
    if (state.selectedVideo) loadComments(state.selectedVideo._id).catch((err) => toast(err.message, "err"));
  });

  $("add-comment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedVideo) return;
    const form = e.currentTarget;
    try {
      await api(`/api/v1/comments/${state.selectedVideo._id}`, {
        method: "POST",
        body: { content: form.elements.content.value.trim() },
      });
      form.reset();
      toast("Comment added");
      await loadComments(state.selectedVideo._id);
    } catch (err) {
      toast(err.message, "err");
    }
  });

  // Tweet handlers
  $("create-tweet-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api("/api/v1/tweets", {
        method: "POST",
        body: { content: form.elements.content.value.trim() },
      });
      form.reset();
      toast("Tweet posted");
      await loadTweets($("fetch-tweets-form").elements.userId.value);
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("fetch-tweets-form").addEventListener("submit", (e) => {
    e.preventDefault();
    loadTweets(e.currentTarget.elements.userId.value).catch((err) => toast(err.message, "err"));
  });

  // Playlist handlers
  $("create-playlist-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api("/api/v1/playlist", {
        method: "POST",
        body: {
          name: form.elements.name.value.trim(),
          description: form.elements.description.value.trim(),
        },
      });
      form.reset();
      toast("Playlist created");
      await loadPlaylists($("fetch-playlists-form").elements.userId.value);
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("fetch-playlists-form").addEventListener("submit", (e) => {
    e.preventDefault();
    loadPlaylists(e.currentTarget.elements.userId.value).catch((err) => toast(err.message, "err"));
  });

  $("update-playlist-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedPlaylistId) return;
    const form = e.currentTarget;
    try {
      await api(`/api/v1/playlist/${state.selectedPlaylistId}`, {
        method: "PATCH",
        body: {
          name: form.elements.name.value.trim(),
          description: form.elements.description.value.trim(),
        },
      });
      toast("Playlist updated");
      await openPlaylistDetail(state.selectedPlaylistId);
      await loadPlaylists();
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("delete-playlist-btn").addEventListener("click", async () => {
    if (!state.selectedPlaylistId) return;
    if (!confirm("Delete this playlist?")) return;
    try {
      await api(`/api/v1/playlist/${state.selectedPlaylistId}`, { method: "DELETE" });
      state.selectedPlaylistId = null;
      $("playlist-detail-card").classList.add("hidden");
      toast("Playlist deleted");
      await loadPlaylists();
    } catch (err) {
      toast(err.message, "err");
    }
  });

  $("add-playlist-video-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedPlaylistId) return;
    const form = e.currentTarget;
    const videoId = form.elements.videoId.value.trim();
    try {
      await api(`/api/v1/playlist/${state.selectedPlaylistId}/video/${videoId}`, { method: "POST" });
      form.reset();
      toast("Video added to playlist");
      await openPlaylistDetail(state.selectedPlaylistId);
    } catch (err) {
      toast(err.message, "err");
    }
  });

  // Dashboard handler
  $("load-dashboard-btn").addEventListener("click", loadDashboard);

  // Boot
  renderSession();
  checkHealth();
  if (state.accessToken) {
    fetchCurrentUser(true);
  }
})();
