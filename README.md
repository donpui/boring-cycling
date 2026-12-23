# Boring Bicycle Dash

An endless runner game where you control a bicycle and avoid obstacles. Built with vanilla JavaScript and HTML5 Canvas.

## Features

- 🚴 Endless bicycle runner gameplay
- 📊 Score tracking and leaderboard
- 📱 Mobile-friendly touch controls
- ⌨️ Desktop keyboard controls (arrow keys)
- 💾 Persistent score storage with Turso database

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
export TURSO_DATABASE_URL="your-turso-database-url"
export TURSO_DB_NAME="boring-cycling"  # optional
```

3. Initialize the database:
```bash
npm run setup-db
```

4. Serve the application (using your preferred static file server or deploy to a platform like Vercel/Netlify)

```bash
vercel dev
```

## How to Play

- **Desktop**: Press Space to ride and steer with the arrow keys. Press P to pause or resume.
- **Mobile**: Tap to ride, steer with the four arrow buttons, and use the pause button in the playfield. Switching tabs pauses the ride until you resume.
- Watch for dogs and cats crossing from either shoulder, and for fast cyclists coming the other way.
- Earn 1 point for passing a runner, trash bag, or pothole, 2 for an animal, 3 for an oncoming cyclist, and 10 for a car.
- Save your score with an optional name to appear on the leaderboard

## Tech Stack

- Vanilla JavaScript (ES6 modules)
- HTML5 Canvas for the riders and obstacles, WebGL 2 for the live coast road (falls back to a still photo)
- Turso (libSQL) for database
- Serverless API endpoints for score management

