# HSoCrack Games catalogue

Add each game to `catalog.json` using this shape:

```json
{
  "version": 1,
  "games": [
    {
      "id": "example-game",
      "title": "Example Game",
      "genre": "Puzzle",
      "icon": "art/example-game.webp",
      "entry": "example-game/index.html"
    }
  ]
}
```

All `icon` and `entry` paths are relative to this `games/` directory. Keep game files and their assets in this directory. The dashboard accepts only same-origin paths within `/games/` and launches entries in a popup without browser chrome. There are currently no games in the catalogue; add the game files before adding their catalogue records.
