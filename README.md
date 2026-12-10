# lafzon (`lafzon.in`)

A quiet, uncluttered literary platform for **independent writers and their original works** — dedicated strictly to **Ghazal (ग़ज़ल)**, **Shayari (शायरी)**, and **Nazm (नज़्म)** in Hindi (Devanagari), Urdu (Nastaliq), and Roman scripts.

## Project Structure

```text
lafzon-site/
├── index.html                  # Page 1 (Home): Hero collage + 5-slide curated showcases + floral letterbox
├── diwan.html                  # Page 2 (Diwan): Full searchable/filterable anthology + floral letterbox
├── css/
│   └── styles.css              # Poetic Vintage Botanical & Editorial Collage CSS
├── js/
│   ├── data.js                 # Form metadata, storage keys, featured seed works
│   └── app.js                  # Atmosphere toggle, script detection, composer, search & feed
├── assets/
│   ├── lafzon-logo.png         # Optimized transparent web logo (320×320)
│   ├── lafzon-icon-512.png     # Square medallion icon (512×512)
│   ├── apple-touch-icon.png    # Touch icon (180×180)
│   ├── favicon.png             # Browser favicon (64×64)
│   ├── og-image.png            # Open Graph / Twitter social share preview (1200×630)
│   ├── botanical-hero.jpg      # Chiaroscuro hibiscus & marigold film photograph
│   └── botanical-plate.jpg     # Candlelit brass nib & pressed petals film plate
├── robots.txt                  # Search engine crawl directives
├── sitemap.xml                 # XML sitemap
├── site.webmanifest            # Web app manifest
└── lafzon-logo.png             # Original high-resolution brand artwork
```

## Features

- **Brand Emblem & Adaptive Themes**: Features the fountain-pen `lafzon` logo across header, footer, favicon, and social cards with three literary themes (`Paper`, `Sepia`, `Night`).
- **Automatic Multi-Script Typesetting**: Live Unicode detection automatically formats Devanagari Hindi, RTL Nastaliq Urdu, and Roman verses.
- **Independent Writer Discovery**: Filter by form (`Ghazal`, `Shayari`, `Nazm`), search across verses and writer names, or click any writer's pen name to browse their works.
- **SEO & Structured Data**: Includes meta descriptions, independent-writer keywords, Open Graph/Twitter cards, `robots.txt`, `sitemap.xml`, microdata, and Schema.org `JSON-LD` (`Organization`, `WebSite`, `CollectionPage`, `ItemList`).
