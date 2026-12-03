
const API_URL = "https://mafe-chat-server.manysalhpwr.workers.dev";

// ==============================
// ELEMENTS
// ==============================

const loginScreen = document.getElementById("loginScreen");
const chatApp = document.getElementById("chatApp");

const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");

const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const messages = document.getElementById("messages");

const chatList = document.getElementById("chatList");
const chatTitle = document.getElementById("chatTitle");

const myDisplayName = document.getElementById("myDisplayName");
const profileAvatar = document.getElementById("profileAvatar");

const logoutButton = document.getElementById("logoutButton");
const mobileBackButton = document.getElementById("mobileBackButton");

const profileModal = document.getElementById("profileModal");
const editProfileButton = document.getElementById("editProfileButton");
const displayNameInput = document.getElementById("displayNameInput");
const saveProfileButton = document.getElementById("saveProfileButton");
const cancelProfileButton = document.getElementById("cancelProfileButton");

// ==============================
// APP STATE
// ==============================

let token = localStorage.getItem("mf_token");
let userId = Number(localStorage.getItem("mf_user_id"));

let conversations = [];
let selectedConversation = null;

let lastMessagesSignature = "";

let loadingMessages = false;
let messagesAbortController = null;
let pendingMessageReload = false;
let loadingConversations = false;

// ==============================
// API
// ==============================

async function api(path, options = {}) {
    const totalStart = performance.now();

    const headers = {
        "Content-Type": "application/json",

        ...(token
            ? { Authorization: `Bearer ${token}` }
            : {}),

        ...options.headers
    };

    console.log("REQUEST URL:", JSON.stringify(API_URL + path));
    console.log("RAW PATH:",JSON.stringify(path));

    const fetchStart = performance.now();

    const response = await fetch(API_URL + path.trim(), {
        ...options,
        headers
    });

    console.log(
        "FETCH TIME:",
        Math.round(performance.now() - fetchStart),
        "ms"
    );

    const jsonStart = performance.now();

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Invalid server response");
    }

    console.log(
        "JSON TIME:",
        Math.round(performance.now() - jsonStart),
        "ms"
    );

    console.log(
        "TOTAL API TIME:",
        Math.round(performance.now() - totalStart),
        "ms"
    );

    if (!response.ok) {
        throw new Error(data.error || "Request failed");
    }

    return data;
}
async function login() {
    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
        loginError.textContent = "Enter username and password.";
        return;
    }

    loginButton.disabled = true;
    loginError.textContent = "Logging in...";

    try {
        const data = await api("/login", {
            method: "POST",
            body: JSON.stringify({
                username,
                password
            })
        });

        token = data.token;
        userId = Number(data.userId);

        if (!token || !Number.isInteger(userId) || userId < 1) {
    throw new Error("Invalid login response");
}

        localStorage.setItem("mf_token", token);
        localStorage.setItem("mf_user_id", String(userId));

        passwordInput.value = "";
        loginError.textContent = "";

        await startApp();

    } catch (error) {
        loginError.textContent = "Login failed. Check your details.";
        console.error("Login error:", error);

    } finally {
        loginButton.disabled = false;
    }
}

// ==============================
// OPEN APP
// ==============================

async function startApp() {
    if (!token || !userId) {
        showLogin();
        return;
    }

    try {
       const startTime = performance.now();

const data = await api("/me");

console.log(
    "ME API TIME:",
    Math.round(performance.now() - startTime),
    "ms"
);

        if (myDisplayName) {
            myDisplayName.textContent =
                data.displayName || "کاربر";
        }

        loginScreen.hidden = true;
        chatApp.hidden = false;

        const chatStart = performance.now();

await loadConversations();

console.log(
    "CONVERSATIONS TIME:",
    Math.round(performance.now() - chatStart),
    "ms"
);


} catch (error) {
        console.error("App startup error:", error);
        loginScreen.hidden = true;
        chatApp.hidden = true;

     loginError.textContent = "اتصال به سرور برقرار نشد. در حال تلاش مجدد";
    }
}

function showLogin() {
    loginScreen.hidden = false;
    chatApp.hidden = true;
}

// ==============================
// CONVERSATIONS
// ==============================

function getMembers(conversation) {
    if (!conversation.members) {
        return [];
    }

    return conversation.members
        .split("|")
        .map(member => {
            const separator = member.indexOf(":");

            if (separator === -1) {
                return null;
            }

            return {
                id: Number(member.slice(0, separator)),
                displayName: member.slice(separator + 1)
            };
        })
        .filter(member => member && Number.isInteger(member.id));
}

async function loadConversations() {
    if (loadingConversations) {
        return;
    }

    loadingConversations = true;

    try {
        const data = await api("/conversations");

        conversations = data.conversations || [];

        renderConversationList();

    } catch (error) {
        console.error("Conversation loading error:", error);
        alert("Could not load conversations.");

    } finally {
        loadingConversations = false;
    }
}

function renderConversationList() {
    if (!chatList) {
        return;
    }

    const buttons = chatList.querySelectorAll(".chat-item");

    buttons.forEach(button => {
        const target = button.dataset.chat;

        button.classList.remove("active");

        let conversation = null;
        let displayName = "";

        if (target === "group") {
            conversation = conversations.find(
                item => item.type === "group"
            );

            displayName = "Group";

        } else {
            const targetUserId = Number(target);

            conversation = conversations.find(item => {
                if (item.type !== "private") {
                    return false;
                }

                const members = getMembers(item);

                return (
                    members.some(member => member.id === targetUserId) &&
                    members.some(member => member.id === userId)
                );
            });

            const member = conversation
                ? getMembers(conversation).find(
                    item => item.id === targetUserId
                )
                : null;

            displayName = member?.displayName ||` User ${target}`;
        }

        const nameElement = button.querySelector(".chat-name");

        if (nameElement) {
            nameElement.textContent = displayName;
        }

        if (!conversation) {
            button.disabled = true;
            button.hidden = true;
            return;
        }

        button.hidden = false;
        button.disabled = false;

        if (
            selectedConversation &&
            Number(selectedConversation.id) === Number(conversation.id)
        ) {
            button.classList.add("active");
        }

        button.onclick = () => {
            selectConversation(conversation);
        };
    });
}

// ==============================
// SELECT CONVERSATION
// ==============================

async function selectConversation(conversation) {
    console.log("CHAT CLICKED:", conversation);
    console.log("SELECTED COVERSATION:",
        conversation
    );
    if (!conversation) {
        return;
    }

    if (messagesAbortController){
        messagesAbortController.abort();
        messagesAbortController = null;
    }

    selectedConversation = conversation;
    lastMessagesSignature = "";

    const isGroup = conversation.type === "group";

    let title = "Group";

    if (!isGroup) {
        const otherMember = getMembers(conversation).find(
            member => member.id !== userId
        );

        title = otherMember?.displayName || "Private chat";
    }

    if (chatTitle) {
        chatTitle.textContent = title;
    }

    messageInput.disabled = false;
    sendButton.disabled = false;

    chatApp.classList.add("chat-open");

    renderConversationList();

    await loadMessages();
}

// ==============================
// MESSAGE TIME
// ==============================

function formatTime(value) {
    if (!value) {
        return "";
    }


let date;

    if (value.endsWith("Z")) {
        date = new Date(value);
    } else {
        date = new Date(value.replace(" ", "T") + "Z");
    }

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });
}

// ==============================
// EMPTY STATE
// ==============================

function showEmptyState() {
    messages.innerHTML = 
      `  <div class="empty-state">
            <div class="empty-icon">✦</div>
            <h2>به MAFTE خوش آمدی</h2>
            <p>برای شروع، یک گفت‌وگو انتخاب کن.</p>
        </div>`
    ;
}

// ==============================
// RENDER MESSAGES
// ==============================
// ==============================
// RENDER MESSAGES
// ==============================

function renderMessages(items) {
    messages.innerHTML = "";

    if (!items.length) {
        showEmptyState();
        return;
    }

    const isGroup =
        selectedConversation?.type === "group";

    items.forEach(item => {
        const outgoing =
            Number(item.sender_id) === userId;

        const message = document.createElement("div");

        message.className = outgoing
            ? "message outgoing"
            : "message incoming";

        if (isGroup) {
            const sender = document.createElement("div");

            sender.className = "message-sender";
            sender.textContent = item.sender_name || "کاربر";

            message.appendChild(sender);
        }

        const content = document.createElement("div");

        content.className = "message-content";
        content.textContent = item.content || "";

        message.appendChild(content);

        const time = document.createElement("span");

        time.className = "message-time";
        time.textContent = formatTime(item.created_at);

        if (outgoing && !isGroup) {
            const status = document.createElement("span");

            status.className = item.seen_at
                ? "message-status seen"
                : "message-status";

            status.textContent = item.seen_at ? " ✓✓" : " ✓";

            time.appendChild(status);
        }

        message.appendChild(time);

        const actions = document.createElement("div");

        actions.className = "message-actions";

        if (!isGroup) {
            const deleteSelf = document.createElement("button");

            deleteSelf.textContent = "حذف برای من";

            deleteSelf.addEventListener("click", async () => {
                if (!confirm("این پیام فقط برای خودت حذف شود؟")) {
                    return;
                }

                await deleteMessage(item.id, "self");
            });

            actions.appendChild(deleteSelf);
        }

        if (outgoing) {
            const deleteEveryone = document.createElement("button");

            deleteEveryone.textContent = "حذف برای همه";

            deleteEveryone.addEventListener("click", async () => {
                if (!confirm("پیام برای همه حذف شود؟")) {
                    return;
                }

                await deleteMessage(item.id, "everyone");
            });

            actions.appendChild(deleteEveryone);
        }

        if (actions.children.length > 0) {
            message.appendChild(actions);
        }

        messages.appendChild(message);
    });

    messages.scrollTop = messages.scrollHeight;
}

// ==============================
// LOAD MESSAGES
// ==============================

async function loadMessages() {
    if (
        !token ||
        !selectedConversation
    ) {
        return;
    }

    if (loadingMessages) {
        pendingMessageReload = true;
        return;
    }

    loadingMessages = true;

    const conversationId = selectedConversation.id;

    try {
        const messageStart = performance.now();
      messagesAbortController = new AbortController();

const data = await api(
  `  /messages?conversationId=${encodeURIComponent(conversationId)}`,
    {
        signal: messagesAbortController.signal
    }
);


console.log(
    "MESSAGES API TIME:",
    Math.round(performance.now()-messageStart),
    "ms"
);
        if (
            !selectedConversation ||
            Number(selectedConversation.id) !== Number(conversationId)
        ) {
            return;
        }

        const items = data.messages || [];


const signature = JSON.stringify(
            items.map(item => [
                item.id,
                item.content,
                item.seen_at,
                item.sender_name
            ])
        );

        if (signature !== lastMessagesSignature) {
            lastMessagesSignature = signature;
            renderMessages(items);
        }

    } catch (error) {
    if (error.name === "AbortError") {
        return;
    }

    console.error("Message loading error:", error);
    } finally {
        if (messagesAbortController?.signal.aborted){
            messagesAbortController = null;
        }
        loadingMessages = false;

        if (pendingMessageReload) {
            pendingMessageReload = false;
            loadMessages();
        }
    }
}

// ==============================
// SEND MESSAGE
// ==============================

async function sendMessage() {
    const content = messageInput.value.trim();

    if (
        !content ||
        !token ||
        !selectedConversation ||
        sendButton.disabled
    ) {
        return;
    }

    const conversationId = selectedConversation.id;

    sendButton.disabled = true;

    try {
        await api("/messages", {
            method: "POST",
            body: JSON.stringify({
                conversationId,
                content
            })
        });

        if (messageInput.value.trim() === content) {
            messageInput.value = "";
        }

        if (
            selectedConversation &&
            Number(selectedConversation.id) === Number(conversationId)
        ) {
            lastMessagesSignature = "";
            await loadMessages();
        }

    } catch (error) {
        console.error("Send message error:", error);
        alert("Message could not be sent: " + error.message);

    } finally {
        sendButton.disabled = false;
    }
}

// ==============================
// DELETE MESSAGE
// ==============================

async function deleteMessage(messageId, mode) {
    try {
        await api("/messages/delete", {
            method: "POST",
            body: JSON.stringify({
                messageId,
                mode
            })
        });

        lastMessagesSignature = "";

        await loadMessages();

    } catch (error) {
        console.error("Delete message error:", error);
        alert("حذف پیام انجام نشد: " + error.message);
    }
}

// ==============================
// PROFILE
// ==============================

function openProfile() {
    if (!profileModal) {
        return;
    }

    displayNameInput.value =
        myDisplayName?.textContent || "";

    profileModal.hidden = false;
}

function closeProfile() {
    if (profileModal) {
        profileModal.hidden = true;
    }
}

async function saveProfile() {
    const displayName = displayNameInput.value.trim();

    if (!displayName || displayName.length > 30) {
        alert("نام نمایشی باید بین ۱ تا ۳۰ کاراکتر باشد.");
        return;
    }

    saveProfileButton.disabled = true;

    try {
        const data = await api("/profile", {
            method: "POST",
            body: JSON.stringify({
                displayName
            })
        });

        myDisplayName.textContent = data.displayName;

        closeProfile();

        await loadConversations();

        if (selectedConversation) {
            const updatedConversation = conversations.find(
                item => Number(item.id) === Number(selectedConversation.id)
            );

            if (updatedConversation) {
                selectedConversation = updatedConversation;
                await selectConversation(updatedConversation);
            }
        }

    } catch (error) {
        console.error("Profile error:", error);
        alert("ذخیره پروفایل انجام نشد: " + error.message);

    } finally {
        saveProfileButton.disabled = false;
    }
}

// ==============================
// LOGOUT
// ==============================

function logout() {
    localStorage.removeItem("mf_token");
    localStorage.removeItem("mf_user_id");

    token = null;
    userId = null;

    conversations = [];
    selectedConversation = null;

    lastMessagesSignature = "";


loadingMessages = false;
    pendingMessageReload = false;

    passwordInput.value = "";
    usernameInput.value = "";
    loginError.textContent = "";

    messageInput.value = "";
    messageInput.disabled = true;
    sendButton.disabled = true;

    messages.innerHTML = "";

    chatApp.classList.remove("chat-open");

    closeProfile();
    showLogin();
}

// ==============================
// EVENT LISTENERS
// ==============================

loginButton.addEventListener("click", login);

passwordInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        login();
    }
});

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

if (logoutButton) {
    logoutButton.addEventListener("click", logout);
}

if (editProfileButton) {
    editProfileButton.addEventListener("click", openProfile);
}

if (profileAvatar) {
    profileAvatar.addEventListener("click", openProfile);
}

if (saveProfileButton) {
    saveProfileButton.addEventListener("click", saveProfile);
}

if (cancelProfileButton) {
    cancelProfileButton.addEventListener("click", closeProfile);
}

if (mobileBackButton) {
    mobileBackButton.addEventListener("click", () => {
        chatApp.classList.remove("chat-open");
    });
}

// ==============================
// TEMPORARY MESSAGE REFRESH
// ==============================

// Temporary polling.
// WebSocket will replace this in the real-time stage.

setInterval(() => {
    if (
        token &&
        !chatApp.hidden &&
        selectedConversation &&
        document.visibilityState === "visible"
    ) {
        loadMessages();
    }
}, 10000);

// ==============================
// START
// ==============================

startApp();
