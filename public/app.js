/**
 * CampusKart - Frontend Core Application Logic
 */

// ==========================================
// 1. GLOBAL STATE
// ==========================================
const state = {
  user: null,
  token: null,
  listings: [],
  currentListing: null,
  chats: [],
  currentChat: null,
  currentMessages: [],
  deals: [],
  activeCategory: 'All',
  searchQuery: '',
  sortBy: 'recent',
  chatPollInterval: null,
  postImages: [], // holds base64 encoded images for preview
  postFiles: []   // holds actual File objects for upload
};

const CATEGORIES = ['All', 'Books', 'Electronics', 'Hostel Items', 'Furniture', 'Misc'];

// ==========================================
// 2. UTILITY & HELPER FUNCTIONS
// ==========================================

// Base API URL call wrapper
async function api(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(state.token && { 'Authorization': `Bearer ${state.token}` })
  };

  const config = {
    ...options,
    headers: {
      ...headers,
      ...options.headers
    }
  };

  try {
    const res = await fetch(`/api/${endpoint}`, config);
    
    if (res.status === 401) {
      toast('Session expired. Please log in again.', 'error');
      logout();
      return;
    }
    
    const data = await res.json();
    
    if (!res.ok) {
      throw new Error(data.error || data.message || 'Something went wrong');
    }
    
    return data;
  } catch (err) {
    toast(err.message, 'error');
    throw err;
  }
}

// Custom Toast notification
function toast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toastElement = document.createElement('div');
  toastElement.className = `toast ${type}`;
  
  let icon = 'ℹ️';
  if (type === 'success') icon = '✅';
  if (type === 'error') icon = '❌';
  if (type === 'warning') icon = '⚠️';

  toastElement.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px;">
      <span>${icon}</span>
      <span>${message}</span>
    </div>
    <span class="toast-close">&times;</span>
  `;

  // Attach close event
  toastElement.querySelector('.toast-close').addEventListener('click', () => {
    toastElement.remove();
  });

  container.appendChild(toastElement);

  // Auto-remove after 3.5 seconds
  setTimeout(() => {
    toastElement.style.animation = 'slideOutRight 0.3s forwards';
    setTimeout(() => toastElement.remove(), 300);
  }, 3500);
}

// Relative time formatter
function formatTime(dateString) {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now - date;
  
  if (isNaN(diffMs)) return 'recently';
  
  const diffSecs = Math.floor(diffMs / 1000);
  if (diffSecs < 60) return 'just now';
  
  const diffMins = Math.floor(diffSecs / 60);
  if (diffMins < 60) return `${diffMins}m ago`;
  
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'yesterday';
  return `${diffDays}d ago`;
}

// Currency format INR
function formatPrice(num) {
  return Number(num).toLocaleString('en-IN');
}

// Simple Input Debouncing
function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// Initials extractor for avatar fallback
function generateInitials(name) {
  if (!name) return 'ST';
  const parts = name.trim().split(' ');
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
}

// HTML XSS Escaping
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.innerText = str;
  return div.innerHTML;
}

// ==========================================
// 3. SPA ROUTER
// ==========================================
function navigate(hash) {
  window.location.hash = hash;
}

async function router() {
  const hash = window.location.hash || '#home';
  
  // Clean up any active intervals
  if (state.chatPollInterval) {
    clearInterval(state.chatPollInterval);
    state.chatPollInterval = null;
  }

  // Route Guards
  const publicHashes = ['#splash', '#auth'];
  if (!state.user && !publicHashes.includes(hash)) {
    navigate('#auth');
    return;
  }

  // Deactivate all screens, activate matched screen
  const screens = document.querySelectorAll('.screen');
  screens.forEach(s => s.classList.remove('active'));

  // Parse path and query parameters
  const [route, id] = hash.split('/');
  
  let targetScreen = route.replace('#', 'screen-');
  const activeScreenElement = document.getElementById(targetScreen);
  
  if (activeScreenElement) {
    activeScreenElement.classList.add('active');
  }

  // Route switcher executions
  switch (route) {
    case '#home':
      updateBottomNav('home');
      await renderHome();
      break;
    case '#listing':
      if (id) {
        updateBottomNav(null); // hide bottom nav
        await renderListingDetail(id);
      } else {
        navigate('#home');
      }
      break;
    case '#post':
      updateBottomNav('post');
      renderPost();
      break;
    case '#chats':
      updateBottomNav('chats');
      await renderChats();
      break;
    case '#chat':
      if (id) {
        updateBottomNav(null);
        await renderChat(id);
      } else {
        navigate('#chats');
      }
      break;
    case '#profile':
      updateBottomNav('profile');
      await renderProfile();
      break;
    case '#admin':
      updateBottomNav(null);
      await renderAdmin();
      break;
    case '#auth':
      updateBottomNav(null);
      renderAuth();
      break;
    case '#splash':
      updateBottomNav(null);
      break;
    default:
      navigate('#home');
  }
}

// Bottom nav highlight manager
function updateBottomNav(activeItem) {
  const bottomNav = document.getElementById('bottom-nav');
  if (!activeItem) {
    bottomNav.classList.add('hidden');
    return;
  }
  
  bottomNav.classList.remove('hidden');
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    item.classList.remove('active');
    if (item.id === `nav-item-${activeItem}`) {
      item.classList.add('active');
    }
  });
}

// ==========================================
// 4. AUTHENTICATION MODULE
// ==========================================
function renderAuth() {
  const tabLogin = document.getElementById('tab-login-btn');
  const tabRegister = document.getElementById('tab-register-btn');
  const tabIndicator = document.querySelector('.auth-tab-indicator');
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register');
  const otpSection = document.getElementById('otp-section');

  // Reset display
  otpSection.classList.add('hidden');
  formLogin.classList.remove('hidden');
  formRegister.classList.add('hidden');
  tabLogin.classList.add('active');
  tabRegister.classList.remove('active');
  tabIndicator.style.left = '4px';

  // Toggle Tab actions
  tabLogin.onclick = () => {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    tabIndicator.style.left = '4px';
    formLogin.classList.remove('hidden');
    formRegister.classList.add('hidden');
    otpSection.classList.add('hidden');
  };

  tabRegister.onclick = () => {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    tabIndicator.style.left = 'calc(50% - 4px)';
    formRegister.classList.remove('hidden');
    formLogin.classList.add('hidden');
    otpSection.classList.add('hidden');
  };

  // Submit Login
  formLogin.onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    
    try {
      const data = await api('auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      
      saveAuth(data.token, data.user);
      toast(`Welcome back, ${data.user.name}!`, 'success');
      navigate('#home');
    } catch (err) {}
  };

  // Submit Register
  formRegister.onsubmit = async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const phone = document.getElementById('reg-phone').value;
    const password = document.getElementById('reg-password').value;

    try {
      const data = await api('auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password })
      });

      state.token = data.token;
      state.user = data.user;
      
      // If student is automatically verified based on college email
      if (data.user.verified) {
        saveAuth(data.token, data.user);
        toast(`Account created & Verified! Welcome, ${data.user.name}!`, 'success');
        navigate('#home');
      } else {
        // Go to simulated phone OTP screen
        formRegister.classList.add('hidden');
        tabLogin.classList.add('hidden');
        tabRegister.classList.add('hidden');
        document.querySelector('.auth-tabs').style.display = 'none';
        otpSection.classList.remove('hidden');
      }
    } catch (err) {}
  };

  // OTP inputs auto-advance
  const otpInputs = document.querySelectorAll('.otp-digit');
  otpInputs.forEach(input => {
    input.oninput = (e) => {
      if (input.value.length === 1) {
        const nextIdx = parseInt(input.dataset.idx) + 1;
        const nextInput = document.querySelector(`.otp-digit[data-idx="${nextIdx}"]`);
        if (nextInput) nextInput.focus();
      }
    };
    input.onkeydown = (e) => {
      if (e.key === 'Backspace' && input.value.length === 0) {
        const prevIdx = parseInt(input.dataset.idx) - 1;
        const prevInput = document.querySelector(`.otp-digit[data-idx="${prevIdx}"]`);
        if (prevInput) {
          prevInput.focus();
          prevInput.value = '';
        }
      }
    };
  });

  // Verify Phone OTP
  document.getElementById('btn-verify-otp').onclick = async () => {
    let otp = '';
    otpInputs.forEach(input => otp += input.value);
    
    if (otp.length !== 4) {
      toast('Please enter a valid 4-digit code.', 'warning');
      return;
    }

    try {
      const data = await api('auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: state.user.phone, otp })
      });
      
      saveAuth(state.token, data.user);
      toast('Phone verified successfully! Student Trust Score increased!', 'success');
      navigate('#home');
    } catch (err) {}
  };

  // Skip OTP
  document.getElementById('btn-skip-otp').onclick = () => {
    saveAuth(state.token, state.user);
    toast('Access granted. Get verified later inside your profile.', 'info');
    navigate('#home');
  };
}

function saveAuth(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('campuskart_auth', JSON.stringify({ token, user }));
  sessionStorage.setItem('campuskart_session_active', 'true');
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('campuskart_auth');
  sessionStorage.removeItem('campuskart_session_active');
  navigate('#auth');
}

document.getElementById('logout-btn').onclick = logout;

// ==========================================
// 5. LISTINGS MODULE (HOME)
// ==========================================
async function renderHome() {
  const grid = document.getElementById('listings-grid');
  
  // Render search filters & active category first
  renderCategories();
  
  // Show skeleton loading blocks
  grid.innerHTML = Array(6).fill(0).map(() => '<div class="skeleton skeleton-card"></div>').join('');

  try {
    const params = new URLSearchParams();
    if (state.activeCategory !== 'All') params.append('category', state.activeCategory);
    if (state.searchQuery) params.append('search', state.searchQuery);
    params.append('sort', state.sortBy);

    const listings = await api(`listings?${params.toString()}`);
    state.listings = listings;

    // Toggle admin indicators
    const adminBadge = document.getElementById('admin-badge');
    if (state.user && state.user.role === 'admin') {
      adminBadge.classList.remove('hidden');
    } else {
      adminBadge.classList.add('hidden');
    }

    // Results label
    document.getElementById('results-count').innerText = 
      listings.length === 0 ? 'No active deals' : `Found ${listings.length} campus item(s)`;

    if (listings.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="8" y1="12" x2="16" y2="12"></line>
          </svg>
          <p>No listings match your search or filter. Try a broader search!</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = listings.map(l => {
      const isVerified = l.seller && l.seller.verified;
      const initials = generateInitials(l.seller ? l.seller.name : 'St');
      const timeStr = formatTime(l.createdAt);
      
      return `
        <div class="listing-card" onclick="navigate('#listing/${l.id}')">
          <div class="card-image-wrapper">
            <img src="${l.images[0] || 'https://picsum.photos/seed/placeholder/400/300'}" alt="${escapeHtml(l.title)}" loading="lazy">
            <span class="category-badge">${l.category}</span>
          </div>
          <div class="card-body">
            <h3 class="card-title">${escapeHtml(l.title)}</h3>
            <p class="card-price">₹${formatPrice(l.price)}</p>
            <div class="card-meta">
              <span class="seller-info">
                <span style="font-weight: 500;">${escapeHtml(l.seller ? l.seller.name : 'Unknown')}</span>
                ${isVerified ? '<span class="badge-verified" title="Verified Campus Student">✅</span>' : ''}
              </span>
              <span>${timeStr}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {}
}

function renderCategories() {
  const container = document.getElementById('categories-container');
  if (!container) return;
  
  container.innerHTML = CATEGORIES.map(c => `
    <div class="category-pill ${state.activeCategory === c ? 'active' : ''}" onclick="selectCategory('${c}')">
      ${c}
    </div>
  `).join('');
}

function selectCategory(category) {
  state.activeCategory = category;
  renderCategories();
  renderHome();
}

// Bind search, category and sorting options
document.getElementById('search-input').oninput = debounce((e) => {
  state.searchQuery = e.target.value.trim();
  renderHome();
}, 400);

document.getElementById('sort-select').onchange = (e) => {
  state.sortBy = e.target.value;
  renderHome();
};

// ==========================================
// 6. LISTING DETAIL MODULE
// ==========================================
async function renderListingDetail(id) {
  const container = document.getElementById('listing-detail-content');
  container.innerHTML = '<div style="padding: 40px; text-align: center;"><div class="splash-spinner" style="margin:0 auto;"></div></div>';

  try {
    const listing = await api(`listings/${id}`);
    state.currentListing = listing;

    const isOwner = state.user && listing.sellerId === state.user.id;
    const isVerified = listing.seller && listing.seller.verified;
    const isHighTrust = listing.seller && listing.seller.trustScore >= 80;
    
    let imagesHtml = '';
    if (listing.images && listing.images.length > 0) {
      imagesHtml = listing.images.map(img => `<img src="${img}" alt="${escapeHtml(listing.title)}">`).join('');
    } else {
      imagesHtml = `<img src="https://picsum.photos/seed/detail/400/300" alt="${escapeHtml(listing.title)}">`;
    }

    container.innerHTML = `
      <div class="detail-gallery">
        ${imagesHtml}
      </div>
      
      <div class="detail-info-box">
        <div class="detail-price-row">
          <span class="detail-price">₹${formatPrice(listing.price)}</span>
          <span class="detail-category">${listing.category}</span>
        </div>
        
        <h2 class="detail-title">${escapeHtml(listing.title)}</h2>
        
        <div class="detail-desc-box">
          <h3>Description</h3>
          <p>${escapeHtml(listing.description)}</p>
        </div>
        
        <!-- Seller Info Card -->
        <div class="seller-card">
          <div class="seller-avatar">${generateInitials(listing.seller ? listing.seller.name : '?')}</div>
          <div class="seller-details">
            <div class="seller-name">
              <span>${escapeHtml(listing.seller ? listing.seller.name : 'Unknown')}</span>
              ${isVerified ? '<span class="badge-verified" title="Verified Campus Student">✅ Verified</span>' : '<span class="badge-unverified" title="Unverified user">⚠️ Unverified</span>'}
            </div>
            <div class="seller-meta">Member since ${listing.seller ? new Date(listing.seller.createdAt).toLocaleDateString(undefined, {month:'short', year:'numeric'}) : 'recently'}</div>
            <div class="trust-score-badge ${isHighTrust ? '' : 'low'}">
              🛡️ Campus Trust Score: ${listing.seller ? listing.seller.trustScore : 50}%
            </div>
          </div>
        </div>
        
        <!-- Actions -->
        <div class="detail-actions">
          ${isOwner ? `
            <button class="btn btn-danger btn-full" onclick="deleteListing('${listing.id}')">Delete My Listing</button>
          ` : `
            <div style="display: flex; flex-direction: column; gap: 8px; flex: 1;">
              <button class="btn btn-gradient btn-full" onclick="initiateSellerChat('${listing.id}', '${listing.sellerId}')">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                Chat with Seller
              </button>
              <button class="btn btn-full" style="background: linear-gradient(135deg, #00c853 0%, #00e676 100%); color: white;" onclick="openEscrowModal('${listing.id}', '${listing.sellerId}', ${listing.price})">
                🔒 Buy with Escrow
              </button>
            </div>
            <button class="btn btn-glass" onclick="openReportUserModal('${listing.sellerId}')" title="Report User">
              ⚠️
            </button>
          `}
        </div>
        
        <!-- Safety Alert -->
        <div class="safety-banner">
          <div class="safety-banner-title">
            <span>🛡️ Campus Safety Guidelines</span>
          </div>
          <p>• Avoid paying online in advance. Pay only inside the campus during meetup.</p>
          <p>• Swap details securely via in-app chat. Do not trust external screenshots.</p>
          <p>• Meet in open campus spots with surveillance (Student center, Main Gate, Library lobby).</p>
        </div>
      </div>
    `;

    // Share button event
    document.getElementById('share-listing-btn').onclick = () => {
      if (navigator.share) {
        navigator.share({
          title: `CampusKart - ${listing.title}`,
          text: `Check out this deal: ${listing.title} for ₹${listing.price} on CampusKart!`,
          url: window.location.href
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(window.location.href);
        toast('Listing link copied to clipboard!', 'success');
      }
    };

  } catch (err) {}
}

async function deleteListing(id) {
  if (!confirm('Are you sure you want to delete this listing?')) return;
  try {
    await api(`listings/${id}`, { method: 'DELETE' });
    toast('Listing deleted successfully.', 'success');
    navigate('#home');
  } catch (err) {}
}

// Start seller chat
async function initiateSellerChat(listingId, sellerId) {
  try {
    const chat = await api('chats', {
      method: 'POST',
      body: JSON.stringify({ listingId, sellerId })
    });
    navigate(`#chat/${chat.id}`);
  } catch (err) {}
}

window.openEscrowModal = (listingId, sellerId, price) => {
  openModal('Secure Escrow Payment', `
    <div style="text-align: center;">
      <p style="font-size: 0.9rem; margin-bottom: 16px;">
        Secure this item by paying into CampusKart Escrow. Funds will be held safely until you receive the item.
      </p>
      <div class="deal-otp-box" style="margin-bottom: 16px;">
        <div class="deal-otp-label">Total to Pay</div>
        <div class="deal-otp-val">₹${formatPrice(price)}</div>
      </div>
      <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 16px;">
        Current Wallet Balance: ₹${formatPrice(state.user.walletBalance || 0)}
      </p>
      <button class="btn btn-gradient btn-full" onclick="initiateEscrowDeal('${listingId}', '${sellerId}', ${price})">Pay & Secure Deal</button>
    </div>
  `);
};

window.initiateEscrowDeal = async (listingId, sellerId, price) => {
  if (state.user.walletBalance < price) {
    toast('Insufficient wallet balance!', 'error');
    return;
  }
  
  try {
    const chat = await api('chats', {
      method: 'POST',
      body: JSON.stringify({ listingId, sellerId })
    });
    
    // Auto-create deal with escrow
    await api('deals', {
      method: 'POST',
      body: JSON.stringify({
        chatId: chat.id,
        listingId,
        meetupLocation: 'Campus (Discuss in chat)',
        meetupTime: 'TBD',
        isEscrow: true
      })
    });
    
    closeModal();
    toast('Escrow funded! Funds secured.', 'success');
    navigate('#chat/' + chat.id);
  } catch(err) {}
};

// ==========================================
// 7. POST LISTING MODULE
// ==========================================
function renderPost() {
  const form = document.getElementById('form-post');
  const trigger = document.getElementById('image-upload-trigger');
  const fileInput = document.getElementById('image-file-input');
  
  // Clear state
  state.postImages = [];
  state.postFiles = [];
  updateImagePreviews();
  form.reset();

  trigger.onclick = () => fileInput.click();

  fileInput.onchange = (e) => {
    const files = Array.from(e.target.files);
    const availableSlots = 4 - state.postImages.length;
    const filesToUpload = files.slice(0, availableSlots);

    if (files.length > availableSlots) {
      toast('Maximum 4 photos allowed.', 'warning');
    }

    filesToUpload.forEach(file => {
      state.postFiles.push(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        state.postImages.push(event.target.result);
        updateImagePreviews();
      };
      reader.readAsDataURL(file);
    });
    
    // Clear input
    fileInput.value = '';
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const title = document.getElementById('post-title').value.trim();
    const category = document.getElementById('post-category').value;
    const price = parseFloat(document.getElementById('post-price').value);
    const description = document.getElementById('post-desc').value.trim();

    if (!category) {
      toast('Please select a category.', 'warning');
      return;
    }

    const formData = new FormData();
    formData.append('title', title);
    formData.append('category', category);
    formData.append('price', price);
    formData.append('description', description);
    state.postFiles.forEach(f => formData.append('images', f));

    try {
      await api('listings', {
        method: 'POST',
        body: formData
      });

      toast('Listing published successfully! 🎉', 'success');
      navigate('#home');
    } catch (err) {}
  };
}

function updateImagePreviews() {
  const grid = document.getElementById('image-preview-grid');
  grid.innerHTML = state.postImages.map((img, idx) => `
    <div class="preview-item">
      <img src="${img}">
      <button class="preview-remove" type="button" onclick="removePostImage(${idx})">&times;</button>
    </div>
  `).join('');
}

window.removePostImage = (idx) => {
  state.postImages.splice(idx, 1);
  state.postFiles.splice(idx, 1);
  updateImagePreviews();
};

// ==========================================
// 8. CHATS & INBOX MODULE
// ==========================================
async function renderChats() {
  const container = document.getElementById('chats-list-container');
  container.innerHTML = '<div style="padding: 40px; text-align: center;"><div class="splash-spinner" style="margin:0 auto;"></div></div>';

  try {
    const chats = await api('chats');
    state.chats = chats;

    // Toggle unread badge in bottom nav
    const hasUnread = chats.some(c => c.unreadCount > 0);
    const dot = document.getElementById('chat-notif-dot');
    if (hasUnread) {
      dot.classList.remove('hidden');
    } else {
      dot.classList.add('hidden');
    }

    if (chats.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
          <p>No active conversations yet.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = chats.map(c => {
      const otherUser = c.otherUser || { name: 'Unknown Student' };
      const initials = generateInitials(otherUser.name);
      const isUnread = c.unreadCount > 0;
      const lastMsgText = c.lastMessage ? c.lastMessage.text : (c.lastMessage && c.lastMessage.image ? '📷 Sent a photo' : 'Tap to start talking');
      const timeStr = c.lastMessage ? formatTime(c.lastMessage.createdAt) : '';

      return `
        <div class="chat-item" onclick="navigate('#chat/${c.id}')">
          <div class="chat-avatar">${initials}</div>
          <div class="chat-info">
            <div class="chat-top-row">
              <span class="chat-name">${escapeHtml(otherUser.name)}</span>
              <span class="chat-time">${timeStr}</span>
            </div>
            <div class="chat-msg-row">
              <span class="chat-preview" style="${isUnread ? 'font-weight: 700; color: white;' : ''}">
                ${escapeHtml(lastMsgText)}
              </span>
              ${isUnread ? `<span class="chat-unread-badge">${c.unreadCount}</span>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {}
}

// ==========================================
// 9. INDIVIDUAL CHAT SYSTEM
// ==========================================
async function renderChat(chatId) {
  const headerContainer = document.getElementById('chat-header-bar');
  const messagesContainer = document.getElementById('messages-container');
  const dealPanel = document.getElementById('deal-status-panel');
  
  headerContainer.innerHTML = '<div style="padding: 4px; text-align: center;"><div class="splash-spinner" style="width:20px;height:20px;"></div></div>';
  messagesContainer.innerHTML = '';
  dealPanel.classList.add('hidden');

  try {
    // 1. Fetch chat metadata and messages
    const chat = await api(`chats`);
    const activeChat = chat.find(c => c.id === chatId);
    if (!activeChat) {
      toast('Chat not found.', 'error');
      navigate('#chats');
      return;
    }
    
    state.currentChat = activeChat;
    const otherUser = activeChat.otherUser;

    headerContainer.innerHTML = `
      <button class="back-btn" onclick="navigate('#chats')">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
      </button>
      <div class="chat-header-user">
        <div class="chat-header-name">
          <span>${escapeHtml(otherUser.name)}</span>
          ${otherUser.verified ? '<span class="badge-verified">✅</span>' : ''}
        </div>
        <div class="chat-header-listing">Item: ${escapeHtml(activeChat.listing ? activeChat.listing.title : 'Marketplace Item')}</div>
      </div>
      
      <!-- Top Deal Creator button -->
      ${activeChat.listing && activeChat.listing.status === 'active' ? `
        <button class="btn btn-gradient btn-pill" onclick="triggerDealFlow('${activeChat.id}')">Make Deal</button>
      ` : ''}
    `;

    // Initialize messages fetching
    await fetchChatMessages(chatId);

    // Setup active deals validation
    await checkActiveDeals(activeChat);

    // Start Polling messages every 3s
    state.chatPollInterval = setInterval(() => fetchChatMessages(chatId), 3000);

    // Image upload trigger inside chat
    const mediaBtn = document.getElementById('chat-media-btn');
    const mediaInput = document.getElementById('chat-media-input');
    
    mediaBtn.onclick = () => mediaInput.click();
    
    mediaInput.onchange = (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          await sendChatMessage(chatId, '', event.target.result);
        };
        reader.readAsDataURL(file);
      }
      mediaInput.value = '';
    };

    // Send button triggers
    const sendBtn = document.getElementById('message-send-btn');
    const input = document.getElementById('message-text-input');
    
    sendBtn.onclick = async () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      await sendChatMessage(chatId, text);
    };

    input.onkeypress = (e) => {
      if (e.key === 'Enter') sendBtn.click();
    };

  } catch (err) {}
}

async function fetchChatMessages(chatId) {
  try {
    const res = await fetch(`/api/chats/${chatId}/messages`, {
      headers: { 'Authorization': `Bearer ${state.token}` }
    });
    
    if (!res.ok) return;
    const messages = await res.json();
    
    // Check if new messages loaded to update UI and scroll down
    if (JSON.stringify(messages) !== JSON.stringify(state.currentMessages)) {
      state.currentMessages = messages;
      renderMessageBubbles();
    }
  } catch (err) {}
}

function renderMessageBubbles() {
  const container = document.getElementById('messages-container');
  if (!container) return;

  const currentScrollTop = container.scrollTop;
  const currentScrollHeight = container.scrollHeight;
  const isNearBottom = (container.clientHeight + currentScrollTop) >= (currentScrollHeight - 120);

  container.innerHTML = state.currentMessages.map(m => {
    const isSent = m.senderId === state.user.id;
    const imgHtml = m.image ? `<img src="${m.image}" class="message-img">` : '';
    
    return `
      <div class="message ${isSent ? 'sent' : 'received'}">
        ${imgHtml}
        ${m.text ? `<div>${escapeHtml(m.text)}</div>` : ''}
        <span class="message-time">${new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
    `;
  }).join('');

  // Scroll bottom on load or active scroll
  if (isNearBottom || currentScrollTop === 0) {
    container.scrollTop = container.scrollHeight;
  }
}

async function sendChatMessage(chatId, text, image = null) {
  try {
    const msg = await api(`chats/${chatId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text, image })
    });
    
    state.currentMessages.push(msg);
    renderMessageBubbles();
  } catch (err) {}
}

// ==========================================
// 10. MEETUP DEAL FLOWS
// ==========================================
async function checkActiveDeals(chat) {
  const dealPanel = document.getElementById('deal-status-panel');
  try {
    const deals = await api('deals');
    const activeDeal = deals.find(d => d.chatId === chat.id && d.status === 'pending');
    
    if (!activeDeal) {
      dealPanel.classList.add('hidden');
      return;
    }

    const isCreator = activeDeal.buyerId === state.user.id;
    
    if (isCreator) {
      // Buyer gets the OTP Code
      dealPanel.innerHTML = `
        <div class="deal-status-info">
          <h4>Meetup OTP Generated</h4>
          <p>Show code to Seller at meetup location.</p>
        </div>
        <div class="deal-otp-box">
          <div class="deal-otp-label">Verify Code</div>
          <div class="deal-otp-val">${activeDeal.otp}</div>
        </div>
      `;
    } else {
      // Seller types the OTP Code
      dealPanel.innerHTML = `
        <div class="deal-status-info" style="flex:1;">
          <h4>Deal Confirmation Needed</h4>
          <p>Enter the 4-digit code shown on the buyer's screen.</p>
          <div style="display:flex; gap: 8px; margin-top: 8px;">
            <input type="text" id="deal-confirm-otp" placeholder="Enter OTP" style="height:32px; padding:0 8px; font-size:0.8rem; width:100px;">
            <button class="btn btn-gradient btn-pill" style="padding:0 12px; height:32px;" onclick="confirmMeetupDeal('${activeDeal.id}')">Verify</button>
          </div>
        </div>
      `;
    }
    dealPanel.classList.remove('hidden');

  } catch (err) {}
}

function triggerDealFlow(chatId) {
  openModal('Arrange Campus Meetup', `
    <form id="deal-meetup-form">
      <div class="form-group">
        <label for="meetup-loc">Meetup Campus Spot</label>
        <input type="text" id="meetup-loc" placeholder="e.g. library center first floor, cafe area" required>
      </div>
      <div class="form-group">
        <label for="meetup-time">Estimated Meetup Time</label>
        <input type="text" id="meetup-time" placeholder="e.g. today 5:00 PM, tomorrow after class" required>
      </div>
      <button type="submit" class="btn btn-gradient btn-full mt-4">Confirm Deal & Generate OTP</button>
    </form>
  `);

  document.getElementById('deal-meetup-form').onsubmit = async (e) => {
    e.preventDefault();
    const meetupLocation = document.getElementById('meetup-loc').value.trim();
    const meetupTime = document.getElementById('meetup-time').value.trim();

    try {
      await api('deals', {
        method: 'POST',
        body: JSON.stringify({
          chatId,
          listingId: state.currentChat.listingId,
          meetupLocation,
          meetupTime
        })
      });

      closeModal();
      toast('Meetup scheduled! Show the OTP to the seller upon checking the item.', 'success');
      
      // Refresh chat deal panel
      await checkActiveDeals(state.currentChat);
    } catch (err) {}
  };
}

window.confirmMeetupDeal = async (dealId) => {
  const otpVal = document.getElementById('deal-confirm-otp').value.trim();
  if (!otpVal) return;

  try {
    await api(`deals/${dealId}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ otp: otpVal })
    });
    
    toast('Deal Verified! Listing marked Sold. Trust rating increased!', 'success');
    
    // Refresh page
    navigate('#chats');
  } catch (err) {}
};

// ==========================================
// 11. STUDENT PROFILE & MY LISTINGS
// ==========================================
async function renderProfile() {
  const container = document.getElementById('profile-content');
  container.innerHTML = '<div style="padding: 40px; text-align: center;"><div class="splash-spinner" style="margin:0 auto;"></div></div>';

  try {
    // Reload latest user stats
    const user = await api('auth/me');
    state.user = user;
    
    const initials = generateInitials(user.name);
    const strokeDashoffset = 204.2 - (204.2 * user.trustScore) / 100;

    // Load user listings
    const myListings = await api(`listings?seller=${user.id}`);

    container.innerHTML = `
      <!-- Profile Header -->
      <div class="profile-head-card">
        <div class="profile-avatar-large">${initials}</div>
        <h2 class="profile-name">
          <span>${escapeHtml(user.name)}</span>
          ${user.verified ? '<span class="badge-verified" title="Verified Campus Student">✅</span>' : ''}
        </h2>
        <p class="profile-email">${escapeHtml(user.email)}</p>
        
        <!-- Trust Scores panel -->
        <div class="trust-score-panel">
          <div class="trust-stat-box">
            <div class="trust-score-circle-wrapper">
              <svg class="trust-score-circle-svg" viewBox="0 0 70 70">
                <defs>
                  <linearGradient id="score-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#00c853" />
                    <stop offset="100%" stop-color="#00e676" />
                  </linearGradient>
                </defs>
                <circle class="trust-score-bg" cx="35" cy="35" r="32.5"></circle>
                <circle class="trust-score-fill" cx="35" cy="35" r="32.5" style="stroke-dashoffset: ${strokeDashoffset};"></circle>
              </svg>
              <div class="trust-score-text">${user.trustScore}%</div>
            </div>
            <span class="trust-score-desc">Campus Trust</span>
          </div>
          
          <div class="trust-stat-box">
            <div class="completed-deals-count">${user.completedDeals}</div>
            <span class="trust-score-desc" style="margin-top: 25px; display:block;">Completed Deals</span>
          </div>
          
          <div class="trust-stat-box">
            <div class="completed-deals-count">₹${formatPrice(user.walletBalance || 0)}</div>
            <span class="trust-score-desc" style="margin-top: 25px; display:block;">Wallet Balance</span>
          </div>
        </div>
      </div>
      
      <!-- Student Verification controls -->
      ${!user.verified ? `
        <div class="safety-banner" style="background: rgba(255, 171, 0, 0.08); border-color: rgba(255, 171, 0, 0.2); margin-bottom: 24px;">
          <div class="safety-banner-title" style="color: #ffd166;">
            <span>⚠️ Get Verified Campus Badge</span>
          </div>
          <p>Verification increases buyer trust by 80% and unlocks listing features.</p>
          <button class="btn btn-gradient btn-pill mt-2" onclick="openPhoneOTPVerification()">Verify Phone Now</button>
        </div>
      ` : ''}
      
      <!-- User's Listings Grid -->
      <div class="profile-section-title">
        <h3>My Campus Listings</h3>
        <span class="results-count">${myListings.length} items</span>
      </div>
      
      <div class="listings-grid">
        ${myListings.length === 0 ? `
          <div class="empty-state" style="grid-column: 1 / -1; padding: 30px 0;">
            <p>You haven't listed any items yet.</p>
            <button class="btn btn-glass mt-2" onclick="navigate('#post')">Sell an Item</button>
          </div>
        ` : myListings.map(l => `
          <div class="listing-card" onclick="navigate('#listing/${l.id}')">
            <div class="card-image-wrapper">
              <img src="${l.images[0] || 'https://picsum.photos/seed/placeholder/400/300'}" alt="${escapeHtml(l.title)}">
              <span class="category-badge">${l.category}</span>
            </div>
            <div class="card-body">
              <h3 class="card-title">${escapeHtml(l.title)}</h3>
              <p class="card-price">₹${formatPrice(l.price)}</p>
            </div>
          </div>
        `).join('')}
      </div>
    `;

  } catch (err) {}
}

function openPhoneOTPVerification() {
  openModal('Student Verification', `
    <div style="text-align: center;">
      <p style="font-size: 0.9rem; margin-bottom: 16px;">We will simulate a 4-digit code. Confirm it to unlock verified student badges.</p>
      <div style="display:flex; justify-content: center; gap: 8px; margin-bottom: 16px;">
        <input type="text" id="prof-otp-val" placeholder="Enter 1234" style="text-align:center; font-size:1.2rem; width:120px; font-weight:bold;">
      </div>
      <button class="btn btn-gradient btn-full" onclick="submitProfileOTP()">Verify Code</button>
    </div>
  `);
}

window.submitProfileOTP = async () => {
  const otpVal = document.getElementById('prof-otp-val').value.trim();
  if (otpVal !== '1234') {
    toast('Simulated OTP code is 1234', 'warning');
    return;
  }

  try {
    await api('auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: state.user.phone, otp: otpVal })
    });
    
    closeModal();
    toast('Student verified! Badge unlocked.', 'success');
    renderProfile();
  } catch (err) {}
};

// ==========================================
// 12. ADMIN PANELS CONTROL
// ==========================================
async function renderAdmin() {
  if (!state.user || state.user.role !== 'admin') {
    navigate('#home');
    return;
  }

  const statUsers = document.getElementById('admin-stat-users');
  const statListings = document.getElementById('admin-stat-listings');
  const statReports = document.getElementById('admin-stat-reports');

  try {
    // Get Stats
    const stats = await api('admin/stats');
    statUsers.innerText = stats.totalUsers;
    statListings.innerText = stats.activeListings;
    statReports.innerText = stats.pendingReports;

    // Load current active tab content
    const activeTab = document.querySelector('.admin-tab.active').dataset.tab;
    await loadAdminTabContent(activeTab);

  } catch (err) {}
}

async function loadAdminTabContent(tab) {
  const usersBody = document.getElementById('table-users-body');
  const listingsBody = document.getElementById('table-listings-body');
  const reportsBody = document.getElementById('table-reports-body');

  document.querySelectorAll('.admin-pane').forEach(p => p.classList.remove('active'));

  if (tab === 'users') {
    document.getElementById('pane-users').classList.add('active');
    usersBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Loading...</td></tr>';
    
    const users = await api('admin/users');
    usersBody.innerHTML = users.map(u => `
      <tr>
        <td>
          <div style="font-weight:600;">${escapeHtml(u.name)}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(u.email)}</div>
        </td>
        <td>${escapeHtml(u.phone)}</td>
        <td>${u.trustScore}%</td>
        <td>
          ${u.role === 'admin' ? '-' : `
            <button class="btn btn-pill ${u.banned ? 'btn-glass' : 'btn-danger'}" onclick="toggleBanUser('${u.id}', ${u.banned})">
              ${u.banned ? 'Unban' : 'Ban'}
            </button>
          `}
        </td>
      </tr>
    `).join('');
  }
  
  else if (tab === 'listings') {
    document.getElementById('pane-listings').classList.add('active');
    listingsBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Loading...</td></tr>';
    
    const listings = await api('admin/listings');
    listingsBody.innerHTML = listings.map(l => `
      <tr>
        <td>
          <div style="font-weight:600; max-width:140px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(l.title)}</div>
          <div style="font-size:0.7rem; color:var(--text-muted);">${l.category}</div>
        </td>
        <td>${escapeHtml(l.seller ? l.seller.name : 'Unknown')}</td>
        <td>₹${formatPrice(l.price)}</td>
        <td>
          <button class="btn btn-pill btn-danger" onclick="adminDeleteListing('${l.id}')">Remove</button>
        </td>
      </tr>
    `).join('');
  }
  
  else if (tab === 'reports') {
    document.getElementById('pane-reports').classList.add('active');
    reportsBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Loading...</td></tr>';
    
    const reports = await api('admin/reports');
    reportsBody.innerHTML = reports.map(r => `
      <tr>
        <td>${escapeHtml(r.reporter ? r.reporter.name : 'User')}</td>
        <td>${escapeHtml(r.reported ? r.reported.name : 'Accused')}</td>
        <td style="max-width:150px; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(r.reason)}</td>
        <td>
          ${r.status === 'pending' ? `
            <button class="btn btn-pill btn-gradient" onclick="resolveReport('${r.id}')">Resolve</button>
          ` : '<span style="color:var(--text-muted)">Resolved</span>'}
        </td>
      </tr>
    `).join('');
  }
}

// Admin action handlers
window.toggleBanUser = async (userId, isBanned) => {
  const action = isBanned ? 'unban' : 'ban';
  if (!confirm(`Are you sure you want to ${action} this user?`)) return;

  try {
    await api(`admin/users/${userId}/ban`, {
      method: 'POST',
      body: JSON.stringify({ action })
    });
    toast(`User account successfully ${isBanned ? 'unbanned' : 'suspended'}.`, 'success');
    renderAdmin();
  } catch (err) {}
};

window.adminDeleteListing = async (listingId) => {
  if (!confirm('Remove this listing from the campus marketplace?')) return;
  try {
    await api(`admin/listings/${listingId}`, { method: 'DELETE' });
    toast('Listing moderated & removed.', 'success');
    renderAdmin();
  } catch (err) {}
};

window.resolveReport = async (reportId) => {
  try {
    await api(`admin/reports/${reportId}/resolve`, { method: 'POST' });
    toast('Report marked resolved.', 'success');
    renderAdmin();
  } catch (err) {}
};

// Admin tab triggers
document.querySelectorAll('.admin-tab').forEach(tab => {
  tab.onclick = (e) => {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    loadAdminTabContent(tab.dataset.tab);
  };
});

// ==========================================
// 13. SAFETY REPORTING / BLOCKS SYSTEMS
// ==========================================
window.openReportUserModal = (reportedId) => {
  openModal('Report Suspicious Activity', `
    <form id="report-user-form">
      <p style="font-size:0.85rem; color:var(--text-secondary); margin-bottom:12px;">Reporting users helps keep our closed community safe. Suspended accounts lose access completely.</p>
      <div class="form-group">
        <label for="report-reason">Reason for Reporting</label>
        <textarea id="report-reason" rows="3" placeholder="Provide details (e.g., suspicious external payment request, false listings, inappropriate behavior)" required></textarea>
      </div>
      <button type="submit" class="btn btn-danger btn-full mt-2">Submit Official Report</button>
    </form>
  `);

  document.getElementById('report-user-form').onsubmit = async (e) => {
    e.preventDefault();
    const reason = document.getElementById('report-reason').value.trim();

    try {
      await api(`users/${reportedId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });

      closeModal();
      toast('Thank you for reporting. Campus administrators have been alerted.', 'success');
    } catch (err) {}
  };
};

// ==========================================
// 14. MODAL OVERLAY WRAPPER
// ==========================================
function openModal(title, contentHtml) {
  const overlay = document.getElementById('modal-overlay');
  const content = document.getElementById('modal-content-area');
  
  content.innerHTML = `
    <div class="modal-header">
      <h3 class="modal-title">${title}</h3>
      <button class="modal-close-btn" onclick="closeModal()">
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
    <div class="modal-body">
      ${contentHtml}
    </div>
  `;
  
  overlay.classList.remove('hidden');
  setTimeout(() => overlay.classList.add('active'), 10);
}

function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.remove('active');
  setTimeout(() => overlay.classList.add('hidden'), 300);
}

window.closeModal = closeModal;

// ==========================================
// 15. INITIALIZATION
// ==========================================
async function init() {
  // Use sessionStorage to track if user logged in during THIS tab session.
  // This prevents auto-login from stale localStorage tokens after server restart.
  const sessionActive = sessionStorage.getItem('campuskart_session_active');
  const saved = localStorage.getItem('campuskart_auth');

  if (sessionActive && saved) {
    try {
      const { token, user } = JSON.parse(saved);
      state.token = token;
      state.user = user;

      // Validate session is still alive on the server
      const validUser = await api('auth/me');
      if (validUser) {
        state.user = validUser;
      } else {
        throw new Error('Invalid session');
      }
    } catch (e) {
      // Session is invalid — clear everything
      state.token = null;
      state.user = null;
      localStorage.removeItem('campuskart_auth');
      sessionStorage.removeItem('campuskart_session_active');
    }
  } else {
    // No active session in this tab — clear any stale data
    state.token = null;
    state.user = null;
    localStorage.removeItem('campuskart_auth');
  }

  // Load Splash briefly, then route
  setTimeout(() => {
    if (state.user) {
      navigate('#home');
    } else {
      navigate('#auth');
    }
  }, 1800);
}

// Start router setups
window.addEventListener('hashchange', router);
window.addEventListener('load', () => {
  router();
  init();
});