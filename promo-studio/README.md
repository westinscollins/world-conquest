# Promo Studio

Turn a song into short promo videos for Instagram Reels and TikTok, all in the browser.

1. **Song**: drop in an MP3/WAV/M4A. It detects the tempo and beat grid, and picks the loudest, most energetic stretch as the hook. Click the waveform to move it; choose 15, 30, 45 or 60 seconds.
2. **Lyrics**: Whisper (via transformers.js) transcribes the clip or the whole song locally. Edit any line, or paste your own lyrics, then use **Sync lines by tapping** to time them exactly.
3. **Footage**: with a free [Pexels API key](https://www.pexels.com/api/), **Find clips that match the lyrics** turns each lyric line into a search (for example "rain" becomes "rain on window") and downloads matching vertical stock clips. You can also search yourself, or add your own videos and photos.
4. **Style**: choose 9:16, 4:5 or 1:1; cut on every beat, every 2 beats, every bar or every 2 bars; pop-in, karaoke or subtitle lyrics; zoom on the beat; and an end card with a call to action.
5. **Post**: ready-made TikTok and Instagram captions with hashtags, plus the exported video to download.

## Run it

It's one static file. Serve the folder and open it in Chrome (best: it exports H.264 MP4):

```bash
npx serve promo-studio      # or: python3 -m http.server, then open /promo-studio/
```

Opening `index.html` straight from disk mostly works too. Serving it is more reliable, because the transcription runs in a module worker.

## Notes

- Nothing is uploaded. The song, the clips and the rendering stay in your browser. Only Pexels searches and the one-time Whisper model download go over the network.
- Export records in real time, so keep the tab in front while it runs.
- Pexels footage is free to use in promos (see the Pexels license). The Instagram caption credits the videographers anyway.
- Whisper gets sung vocals over loud music wrong sometimes. Check the lines before you export.
