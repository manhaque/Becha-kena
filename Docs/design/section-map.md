# Becha-Kena — UI Reference Section Mapping

> **Visual reference:** [ui-reference.jpg](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Docs/design/ui-reference.jpg)
> **Rule:** The reference image is strictly a **visual style guide** (palette, typography, alternating full-width bands, rounded cards, pill CTAs). Every section maps only to real Becha-Kena backend features.

| Reference section | Becha-Kena replacement | Data source |
|---|---|---|
| Header: logo, search, heart, cart (badge), "Sign In" | Logo "Becha-Kena" + tagline "Verified Electronics Marketplace", search, heart = **Saved** (`localStorage` only), cart icon → **Chats** icon with unread dot, Sign In pill / avatar menu | `GET /account/me`, `GET /chats` |
| Sub-nav: Categories, Today's Deals, Bundles, New Arrivals, Trending, Member Zone, "Deal Alerts" | Categories menu, Smartphones, Laptops, Electronics, Just Listed, Near Me; lime outline pill **"+ Post Ad"** | static + `GET /locations` |
| Hero "Great Finds. Better Prices." + chips + "Explore Today's Deals" | "Verified Sellers. Honest Prices." with lime highlight, subtitle "Buy & sell used electronics safely across Bangladesh", chips **100% NID Verified · Real-Time Chat · Free to List**, CTAs **Browse Listings** (purple) + **Post Your Ad** (lime outline); right side: phone/laptop/headphone imagery with floating condition tags (`Like New`, `Brand New`) instead of `-60%` | static |
| Shop By Category (8 tiles) | **Browse by Category**: 3 large tiles (Smartphones, Laptops, Electronics) + **Popular Cities** chips (Dhaka, Chattogram, Sylhet, Rajshahi, Khulna…) | `GET /locations` |
| Daily Deals purple band + countdown + "Add to Cart" | **Just Listed** purple band (newest active listings), no countdown; card badge = condition, button **View & Chat** | `GET /listings?sort=newest&limit=8` |
| Bundle Savings (lime) + Member Exclusive (purple) banners | **Sell in 3 Easy Steps** (lime: Verify NID → Post up to 6 photos → Chat & meet buyer) + **Get Verified with Porichoy** (purple: benefits checklist, CTA "Verify My NID") | static + `/account/me` status |
| Popular Products grid with stars | **Latest Smartphones** grid (no stars): price, condition, area, "x hours ago", Verified badge | `GET /listings?category=SMARTPHONES` |
| Limited Drops dark band "Only 500 Left" | **Laptops Under ৳50,000** dark band, chip shows area instead of stock | `GET /listings?category=LAPTOPS&maxPrice=50000` |
| Grab Your Coupons | **Stay Safe** tips cards: Meet in a public place · Inspect before you pay · Never send advance payment · Report suspicious ads | static |
| "Never Miss a Deal" email subscribe | **Never Miss a Reply** — enable browser notifications CTA (registers device via `POST /account/devices`; hide if not logged in) | `/account/devices` |
| Fast, Secure & Easy Checkout stepper | **How Becha-Kena Works** stepper: Verify → Post/Browse → Chat → Meet & Mark Sold | static |
| Loved By Thousands testimonials | Static testimonials (clearly marketing copy, no review system) | static |
| Footer | Same structure: About, Help (Safety Tips, Posting Rules, FAQ), Company, Legal (Terms, Privacy), social links | static |

## Removed from Reference (Out of Scope)
- Shopping cart and buyer-seller online checkout / escrow
- Coupons, promo codes, and discount percentage tags (`-60%`, `-48%`)
- Membership / VIP tiers ("DealKart+")
- Star ratings and user reviews
- Flash-sale countdown timers *(countdown is used **only** for the seller's 24-hour Undo Sold window)*
- Stock / inventory counts ("Only 500 Left")

