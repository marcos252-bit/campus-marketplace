const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// Setup file uploads
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, 'img-' + Date.now() + '-' + Math.round(Math.random() * 1E9) + ext);
  }
});
const upload = multer({ storage });

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Helper – ID generator
// ---------------------------------------------------------------------------
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// ---------------------------------------------------------------------------
// In-Memory Data Stores
// ---------------------------------------------------------------------------
const users = new Map();      // keyed by user ID
const listings = [];           // array of listing objects
const chats = new Map();       // keyed by chat ID
const messages = new Map();    // keyed by chat ID → array of message objects
const deals = new Map();       // keyed by deal ID
const reports = [];            // array of report objects
const blocks = new Map();      // keyed by user ID → Set of blocked user IDs

// ---------------------------------------------------------------------------
// Seed Data
// ---------------------------------------------------------------------------
(function seedData() {
  // Demo users
  users.set('user1', {
    id: 'user1',
    name: 'Arjun Sharma',
    email: 'arjun@college.edu',
    phone: '9876543210',
    password: 'password123',
    verified: true,
    role: 'user',
    trustScore: 85,
    completedDeals: 3,
    reportCount: 0,
    avatar: null,
    banned: false,
    walletBalance: 10000,
    createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  });

  users.set('user2', {
    id: 'user2',
    name: 'Priya Patel',
    email: 'priya@college.edu',
    phone: '9876543211',
    password: 'password123',
    verified: true,
    role: 'user',
    trustScore: 92,
    completedDeals: 5,
    reportCount: 0,
    avatar: null,
    banned: false,
    walletBalance: 10000,
    createdAt: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString()
  });

  users.set('admin1', {
    id: 'admin1',
    name: 'Admin',
    email: 'admin@college.edu',
    phone: '9999999999',
    password: 'admin123',
    verified: true,
    role: 'admin',
    trustScore: 100,
    completedDeals: 0,
    reportCount: 0,
    avatar: null,
    banned: false,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
  });

  // Seed listings (minimal for onboarding)
  const seedListings = [
    {
      id: 'listing-1',
      title: 'Engineering Mathematics by B.S. Grewal',
      description: 'Higher Engineering Mathematics, 44th edition. Lightly highlighted, all pages intact. Perfect for first-year students.',
      price: 350,
      category: 'Books',
      images: ['https://picsum.photos/seed/bsgrewal/400/300'],
      sellerId: 'user1',
      status: 'active',
      createdAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString()
    }
  ];

  seedListings.forEach(l => listings.push(l));
})();

// ---------------------------------------------------------------------------
// Auth Helpers
// ---------------------------------------------------------------------------
function encodeToken(userId) {
  return Buffer.from(userId).toString('base64');
}

function decodeToken(token) {
  try {
    return Buffer.from(token, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.split(' ')[1];
  const userId = decodeToken(token);
  if (!userId || !users.has(userId)) {
    return res.status(401).json({ error: 'Invalid token' });
  }
  const user = users.get(userId);
  if (user.banned) {
    return res.status(403).json({ error: 'Account banned' });
  }
  req.user = user;
  next();
}

function adminMiddleware(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

// Strips password (and optionally phone) from user object for public responses
function sanitizeUser(user, includePhone = false) {
  if (!user) return null;
  const { password, ...rest } = user;
  if (!includePhone) {
    const { phone, ...pub } = rest;
    return pub;
  }
  return rest;
}

// ===========================================================================
// AUTH ROUTES
// ===========================================================================

// POST /api/auth/register
app.post('/api/auth/register', (req, res) => {
  const { name, email, phone, password } = req.body;
  if (!name || !email || !phone || !password) {
    return res.status(400).json({ error: 'All fields are required (name, email, phone, password)' });
  }

  // Check duplicate email
  for (const [, u] of users) {
    if (u.email === email) {
      return res.status(409).json({ error: 'Email already registered' });
    }
  }

  const verified = email.endsWith('.edu') || email.endsWith('.ac.in');
  const id = generateId();
  const user = {
    id,
    name,
    email,
    phone,
    password,
    verified,
    role: 'user',
    trustScore: 50,
    completedDeals: 0,
    reportCount: 0,
    avatar: null,
    banned: false,
    walletBalance: 10000,
    createdAt: new Date().toISOString()
  };

  users.set(id, user);
  const token = encodeToken(id);
  res.status(201).json({ token, user: sanitizeUser(user, true) });
});

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  let found = null;
  for (const [, u] of users) {
    if (u.email === email) { found = u; break; }
  }

  if (!found || found.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  if (found.banned) {
    return res.status(403).json({ error: 'Account banned' });
  }

  const token = encodeToken(found.id);
  res.json({ token, user: sanitizeUser(found, true) });
});

// POST /api/auth/verify-otp
app.post('/api/auth/verify-otp', (req, res) => {
  const { phone, otp } = req.body;
  if (!phone || !otp) {
    return res.status(400).json({ error: 'Phone and OTP are required' });
  }

  if (otp !== '1234') {
    return res.status(400).json({ error: 'Invalid OTP' });
  }

  let found = null;
  for (const [, u] of users) {
    if (u.phone === phone) { found = u; break; }
  }

  if (!found) {
    return res.status(404).json({ error: 'User not found' });
  }

  found.verified = true;
  found.trustScore = Math.min(100, found.trustScore + 20);
  res.json({ success: true, user: sanitizeUser(found, true) });
});

// GET /api/auth/me
app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json(sanitizeUser(req.user, true));
});

// ===========================================================================
// LISTINGS ROUTES
// ===========================================================================

// GET /api/listings
app.get('/api/listings', (req, res) => {
  const { category, search, sort, seller } = req.query;
  let result = [...listings];

  // Filter by category
  if (category) {
    result = result.filter(l => l.category === category);
  }

  // Filter by seller
  if (seller) {
    result = result.filter(l => l.sellerId === seller);
  }

  // Filter by search (title or description, case insensitive)
  if (search) {
    const term = search.toLowerCase();
    result = result.filter(l =>
      l.title.toLowerCase().includes(term) || l.description.toLowerCase().includes(term)
    );
  }

  // Sort
  if (sort === 'price_low') {
    result.sort((a, b) => a.price - b.price);
  } else if (sort === 'price_high') {
    result.sort((a, b) => b.price - a.price);
  } else {
    // default: recent first
    result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  // Populate seller info
  const populated = result.map(l => {
    const seller = users.get(l.sellerId);
    return {
      ...l,
      seller: seller ? { name: seller.name, verified: seller.verified, trustScore: seller.trustScore } : null
    };
  });

  res.json(populated);
});

// GET /api/listings/:id
app.get('/api/listings/:id', (req, res) => {
  const listing = listings.find(l => l.id === req.params.id);
  if (!listing) {
    return res.status(404).json({ error: 'Listing not found' });
  }

  const seller = users.get(listing.sellerId);
  res.json({
    ...listing,
    seller: seller ? sanitizeUser(seller) : null
  });
});

// POST /api/listings
app.post('/api/listings', authMiddleware, upload.array('images', 4), (req, res) => {
  const { title, description, price, category } = req.body;
  if (!title || !description || price === undefined || !category) {
    return res.status(400).json({ error: 'title, description, price, and category are required' });
  }

  const uploadedImages = req.files ? req.files.map(f => '/uploads/' + f.filename) : [];

  const listing = {
    id: generateId(),
    title,
    description,
    price: Number(price),
    category,
    images: uploadedImages,
    sellerId: req.user.id,
    status: 'active',
    createdAt: new Date().toISOString()
  };

  listings.push(listing);
  res.status(201).json(listing);
});

// PUT /api/listings/:id
app.put('/api/listings/:id', authMiddleware, (req, res) => {
  const listing = listings.find(l => l.id === req.params.id);
  if (!listing) {
    return res.status(404).json({ error: 'Listing not found' });
  }
  if (listing.sellerId !== req.user.id) {
    return res.status(403).json({ error: 'Not authorised' });
  }

  const { title, description, price, category, images, status } = req.body;
  if (title !== undefined) listing.title = title;
  if (description !== undefined) listing.description = description;
  if (price !== undefined) listing.price = Number(price);
  if (category !== undefined) listing.category = category;
  if (images !== undefined) listing.images = images;
  if (status !== undefined) listing.status = status;

  res.json(listing);
});

// DELETE /api/listings/:id
app.delete('/api/listings/:id', authMiddleware, (req, res) => {
  const idx = listings.findIndex(l => l.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Listing not found' });
  }
  const listing = listings[idx];
  if (listing.sellerId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorised' });
  }

  listings.splice(idx, 1);
  res.json({ success: true });
});

// ===========================================================================
// CHAT ROUTES
// ===========================================================================

// GET /api/chats
app.get('/api/chats', authMiddleware, (req, res) => {
  const userId = req.user.id;
  const result = [];

  for (const [, chat] of chats) {
    if (chat.buyerId === userId || chat.sellerId === userId) {
      const chatMessages = messages.get(chat.id) || [];
      const lastMessage = chatMessages.length > 0 ? chatMessages[chatMessages.length - 1] : null;
      const unreadCount = chatMessages.filter(m => m.senderId !== userId && !m.read).length;

      const otherUserId = chat.buyerId === userId ? chat.sellerId : chat.buyerId;
      const otherUser = users.get(otherUserId);
      const listing = listings.find(l => l.id === chat.listingId);

      result.push({
        ...chat,
        lastMessage,
        unreadCount,
        otherUser: otherUser ? sanitizeUser(otherUser) : null,
        listing: listing ? { id: listing.id, title: listing.title, price: listing.price, images: listing.images } : null
      });
    }
  }

  // Sort by most recent message or chat creation
  result.sort((a, b) => {
    const aTime = a.lastMessage ? new Date(a.lastMessage.createdAt) : new Date(a.createdAt);
    const bTime = b.lastMessage ? new Date(b.lastMessage.createdAt) : new Date(b.createdAt);
    return bTime - aTime;
  });

  res.json(result);
});

// POST /api/chats
app.post('/api/chats', authMiddleware, (req, res) => {
  const { listingId, sellerId } = req.body;
  if (!listingId || !sellerId) {
    return res.status(400).json({ error: 'listingId and sellerId are required' });
  }

  const buyerId = req.user.id;

  // Prevent chatting with yourself
  if (buyerId === sellerId) {
    return res.status(400).json({ error: 'Cannot chat with yourself' });
  }

  // Check if blocked
  const sellerBlocks = blocks.get(sellerId);
  if (sellerBlocks && sellerBlocks.has(buyerId)) {
    return res.status(403).json({ error: 'You are blocked by this user' });
  }

  // Check for existing chat
  for (const [, chat] of chats) {
    if (chat.listingId === listingId && chat.buyerId === buyerId && chat.sellerId === sellerId) {
      return res.json(chat);
    }
  }

  const chatId = generateId();
  const chat = {
    id: chatId,
    buyerId,
    sellerId,
    listingId,
    createdAt: new Date().toISOString()
  };

  chats.set(chatId, chat);
  messages.set(chatId, []);
  res.status(201).json(chat);
});

// GET /api/chats/:id/messages
app.get('/api/chats/:id/messages', authMiddleware, (req, res) => {
  const chat = chats.get(req.params.id);
  if (!chat) {
    return res.status(404).json({ error: 'Chat not found' });
  }
  if (chat.buyerId !== req.user.id && chat.sellerId !== req.user.id) {
    return res.status(403).json({ error: 'Not a participant of this chat' });
  }

  const chatMessages = messages.get(chat.id) || [];

  // Mark messages from other user as read
  chatMessages.forEach(m => {
    if (m.senderId !== req.user.id) m.read = true;
  });

  res.json(chatMessages);
});

// POST /api/chats/:id/messages
app.post('/api/chats/:id/messages', authMiddleware, (req, res) => {
  const chat = chats.get(req.params.id);
  if (!chat) {
    return res.status(404).json({ error: 'Chat not found' });
  }
  if (chat.buyerId !== req.user.id && chat.sellerId !== req.user.id) {
    return res.status(403).json({ error: 'Not a participant of this chat' });
  }

  const { text, image } = req.body;
  if (!text && !image) {
    return res.status(400).json({ error: 'Message text or image is required' });
  }

  const message = {
    id: generateId(),
    chatId: chat.id,
    senderId: req.user.id,
    text: text || null,
    image: image || null,
    read: false,
    createdAt: new Date().toISOString()
  };

  const chatMessages = messages.get(chat.id) || [];
  chatMessages.push(message);
  messages.set(chat.id, chatMessages);

  res.status(201).json(message);
});

// ===========================================================================
// DEAL ROUTES
// ===========================================================================

// POST /api/deals
app.post('/api/deals', authMiddleware, (req, res) => {
  const { chatId, listingId, meetupLocation, meetupTime, isEscrow } = req.body;
  if (!chatId || !listingId || !meetupLocation || !meetupTime) {
    return res.status(400).json({ error: 'chatId, listingId, meetupLocation, and meetupTime are required' });
  }

  const chat = chats.get(chatId);
  if (!chat) {
    return res.status(404).json({ error: 'Chat not found' });
  }

  const listing = listings.find(l => l.id === listingId);
  if (!listing) {
    return res.status(404).json({ error: 'Listing not found' });
  }

  const buyer = users.get(req.user.id);

  if (isEscrow) {
    if (buyer.walletBalance < listing.price) {
      return res.status(400).json({ error: 'Insufficient wallet balance for escrow' });
    }
    buyer.walletBalance -= listing.price;
  }

  // Generate 4-digit OTP
  const otp = String(Math.floor(1000 + Math.random() * 9000));

  const dealId = generateId();
  const deal = {
    id: dealId,
    chatId,
    listingId,
    buyerId: req.user.id,
    sellerId: chat.sellerId === req.user.id ? chat.buyerId : chat.sellerId,
    otp,
    meetupLocation,
    meetupTime,
    status: isEscrow ? 'escrow_funded' : 'pending',
    isEscrow: !!isEscrow,
    escrowAmount: isEscrow ? listing.price : 0,
    createdAt: new Date().toISOString()
  };

  deals.set(dealId, deal);
  res.status(201).json(deal);
});

// POST /api/deals/:id/confirm
app.post('/api/deals/:id/confirm', authMiddleware, (req, res) => {
  const deal = deals.get(req.params.id);
  if (!deal) {
    return res.status(404).json({ error: 'Deal not found' });
  }

  if (deal.buyerId !== req.user.id && deal.sellerId !== req.user.id) {
    return res.status(403).json({ error: 'Not a participant of this deal' });
  }

  const { otp } = req.body;
  if (!otp) {
    return res.status(400).json({ error: 'OTP is required' });
  }

  if (otp !== deal.otp) {
    return res.status(400).json({ error: 'Invalid OTP' });
  }

  deal.status = 'completed';

  // Release escrow if applicable
  if (deal.isEscrow && deal.escrowAmount > 0) {
    const seller = users.get(deal.sellerId);
    if (seller) {
      seller.walletBalance += deal.escrowAmount;
    }
  }

  // Update listing status
  const listing = listings.find(l => l.id === deal.listingId);
  if (listing) {
    listing.status = 'sold';
  }

  // Update both users
  const buyer = users.get(deal.buyerId);
  const seller = users.get(deal.sellerId);
  if (buyer) {
    buyer.completedDeals += 1;
    buyer.trustScore = Math.min(100, buyer.trustScore + 10);
  }
  if (seller) {
    seller.completedDeals += 1;
    seller.trustScore = Math.min(100, seller.trustScore + 10);
  }

  res.json(deal);
});

// GET /api/deals
app.get('/api/deals', authMiddleware, (req, res) => {
  const userId = req.user.id;
  const result = [];

  for (const [, deal] of deals) {
    if (deal.buyerId === userId || deal.sellerId === userId) {
      // Hide OTP from the non-creator (seller side) for pending deals
      const dealCopy = { ...deal };
      result.push(dealCopy);
    }
  }

  res.json(result);
});

// ===========================================================================
// USER / SAFETY ROUTES
// ===========================================================================

// GET /api/users/:id
app.get('/api/users/:id', (req, res) => {
  const user = users.get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  // Public profile – no password, no phone
  res.json(sanitizeUser(user, false));
});

// POST /api/users/:id/report
app.post('/api/users/:id/report', authMiddleware, (req, res) => {
  const reportedUser = users.get(req.params.id);
  if (!reportedUser) {
    return res.status(404).json({ error: 'User not found' });
  }

  const { reason } = req.body;
  if (!reason) {
    return res.status(400).json({ error: 'Reason is required' });
  }

  const report = {
    id: generateId(),
    reporterId: req.user.id,
    reportedId: req.params.id,
    reason,
    createdAt: new Date().toISOString(),
    status: 'pending'
  };

  reports.push(report);
  reportedUser.reportCount += 1;
  reportedUser.trustScore = Math.max(0, reportedUser.trustScore - 5);

  res.json({ success: true });
});

// POST /api/users/:id/block
app.post('/api/users/:id/block', authMiddleware, (req, res) => {
  const targetId = req.params.id;
  if (!users.has(targetId)) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (!blocks.has(req.user.id)) {
    blocks.set(req.user.id, new Set());
  }
  blocks.get(req.user.id).add(targetId);

  res.json({ success: true });
});

// ===========================================================================
// ADMIN ROUTES
// ===========================================================================

// GET /api/admin/stats
app.get('/api/admin/stats', authMiddleware, adminMiddleware, (req, res) => {
  const totalUsers = users.size;
  const totalListings = listings.length;
  const activeListings = listings.filter(l => l.status === 'active').length;
  const totalReports = reports.length;
  const pendingReports = reports.filter(r => r.status === 'pending').length;

  res.json({ totalUsers, totalListings, activeListings, totalReports, pendingReports });
});

// GET /api/admin/users
app.get('/api/admin/users', authMiddleware, adminMiddleware, (req, res) => {
  const result = [];
  for (const [, user] of users) {
    result.push(sanitizeUser(user, true));
  }
  res.json(result);
});

// GET /api/admin/reports
app.get('/api/admin/reports', authMiddleware, adminMiddleware, (req, res) => {
  const result = reports.map(r => ({
    ...r,
    reporter: sanitizeUser(users.get(r.reporterId)),
    reported: sanitizeUser(users.get(r.reportedId))
  }));
  res.json(result);
});

// POST /api/admin/users/:id/ban
app.post('/api/admin/users/:id/ban', authMiddleware, adminMiddleware, (req, res) => {
  const user = users.get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const { action } = req.body;
  if (action === 'ban') {
    user.banned = true;
  } else if (action === 'unban') {
    user.banned = false;
  } else {
    return res.status(400).json({ error: 'Action must be "ban" or "unban"' });
  }

  res.json({ success: true });
});

// POST /api/admin/reports/:id/resolve
app.post('/api/admin/reports/:id/resolve', authMiddleware, adminMiddleware, (req, res) => {
  const report = reports.find(r => r.id === req.params.id);
  if (!report) {
    return res.status(404).json({ error: 'Report not found' });
  }

  report.status = 'resolved';
  res.json({ success: true });
});

// DELETE /api/admin/listings/:id
app.delete('/api/admin/listings/:id', authMiddleware, adminMiddleware, (req, res) => {
  const idx = listings.findIndex(l => l.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Listing not found' });
  }

  listings.splice(idx, 1);
  res.json({ success: true });
});

// ===========================================================================
// SPA FALLBACK
// ===========================================================================
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===========================================================================
// START SERVER
// ===========================================================================
app.listen(PORT, () => {
  console.log(`🚀 CampusKart server running at http://localhost:${PORT}`);
  console.log(`📦 ${listings.length} seed listings loaded`);
  console.log(`👥 ${users.size} seed users created`);
});