// ---------- Sample product data (replace with real catalog later) ----------
const PRODUCTS = {
  pentagon: [
    { brand: "PENTAGON", title: "PENTAGON JUNGLE HAT", price: 26 },
    { brand: "PENTAGON", title: "PENTAGON COMBAT CARGO PANT", price: 65 },
    { brand: "PENTAGON", title: "PENTAGON TACTICAL BACKPACK 35L", price: 90 },
    { brand: "PENTAGON", title: "PENTAGON RANGER SOFT SHELL JACKET", price: 120 },
    { brand: "PENTAGON", title: "PENTAGON ELPIS GLOVES", price: 32 },
    { brand: "PENTAGON", title: "PENTAGON KAMO BELT", price: 24 },
  ],
  apex: [
    { brand: "APEX", title: "APEX THERMO LONG SLEEVE TOP", price: 65 },
    { brand: "APEX", title: "APEX TREKKER LITE PANT", price: 120 },
    { brand: "APEX", title: "APEX STEALTH FLEECE JACKET", price: 130 },
    { brand: "APEX", title: "APEX RAIN SHELL SUIT", price: 210 },
    { brand: "APEX", title: "APEX BASE LAYER SET", price: 95 },
    { brand: "APEX", title: "APEX CAMO FACE COVER", price: 20 },
  ],
  trailmark: [
    { brand: "TRAILMARK", title: "TRAILMARK 8X42 BINOCULARS", price: 180 },
    { brand: "TRAILMARK", title: "TRAILMARK RIFLE SCOPE 3-9X40", price: 240 },
    { brand: "TRAILMARK", title: "TRAILMARK RANGEFINDER PRO", price: 160 },
    { brand: "TRAILMARK", title: "TRAILMARK RED DOT SIGHT", price: 110 },
    { brand: "TRAILMARK", title: "TRAILMARK SPOTTING SCOPE 20-60X", price: 220 },
  ],
  ironclad: [
    { brand: "IRONCLAD", title: "IRONCLAD GUN CLEANING KIT", price: 55 },
    { brand: "IRONCLAD", title: "IRONCLAD BORE SOLVENT - 118ML", price: 18 },
    { brand: "IRONCLAD", title: "IRONCLAD WEAPON LUBRICANT - 59ML", price: 15 },
    { brand: "IRONCLAD", title: "IRONCLAD RIFLE MAT", price: 60 },
    { brand: "IRONCLAD", title: "IRONCLAD CLEANING ROD SET", price: 35 },
  ],
};

function cardTemplate(p) {
  return `
    <div class="product-card">
      <div class="product-media">
        <button class="wishlist-toggle" aria-label="Add to wishlist">&#9825;</button>
        <span>${p.title}</span>
      </div>
      <div class="product-info">
        <span class="product-brand">${p.brand}</span>
        <span class="product-title">${p.title}</span>
        <div class="product-bottom">
          <span class="product-price">${p.price.toFixed(2)} USD</span>
          <button class="add-btn">ADD</button>
        </div>
      </div>
    </div>
  `;
}

function renderGrids() {
  document.querySelectorAll("[data-grid]").forEach((grid) => {
    const key = grid.getAttribute("data-grid");
    const items = PRODUCTS[key] || [];
    grid.innerHTML = items.map(cardTemplate).join("");
  });
}

// ---------- Cart ----------
let cartCount = 0;
const cartCountEl = document.querySelector(".cart-count");

function updateCartCount() {
  if (cartCountEl) cartCountEl.textContent = cartCount;
}

document.addEventListener("click", (e) => {
  const addBtn = e.target.closest(".add-btn");
  if (addBtn) {
    cartCount += 1;
    updateCartCount();
    addBtn.textContent = "ADDED";
    addBtn.classList.add("added");
    setTimeout(() => {
      addBtn.textContent = "ADD";
      addBtn.classList.remove("added");
    }, 1200);
    return;
  }

  const wishBtn = e.target.closest(".wishlist-toggle");
  if (wishBtn) {
    wishBtn.classList.toggle("active");
    wishBtn.innerHTML = wishBtn.classList.contains("active") ? "&#9829;" : "&#9825;";
  }
});

// ---------- Promo modal ----------
const modal = document.getElementById("promoModal");
const modalClose = document.getElementById("modalClose");

modalClose?.addEventListener("click", () => modal.classList.add("hidden"));
modal?.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.add("hidden");
});

// ---------- Mobile sidebar ----------
const sidebar = document.getElementById("sidebar");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");
const menuToggle = document.getElementById("menuToggle");

function closeSidebar() {
  sidebar.classList.remove("open");
  sidebarBackdrop.classList.remove("open");
}

menuToggle?.addEventListener("click", () => {
  sidebar.classList.toggle("open");
  sidebarBackdrop.classList.toggle("open");
});
sidebarBackdrop?.addEventListener("click", closeSidebar);

// ---------- Category active state ----------
document.querySelectorAll(".category-nav a").forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    document.querySelectorAll(".category-nav a").forEach((a) => a.classList.remove("active"));
    link.classList.add("active");
    closeSidebar();
  });
});

// ---------- Newsletter ----------
document.getElementById("newsletterForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = e.target.querySelector("input");
  alert(`Thanks for subscribing, ${input.value}!`);
  e.target.reset();
});

renderGrids();
updateCartCount();
