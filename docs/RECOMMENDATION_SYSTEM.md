# StillWorks Music — Personalized Recommendation System

## 1. Event Model (`RecommendationEvent`)
Structured user feedback events are persisted via `POST /api/recommendations/events`:
- Positive signals: `track_completed` (+3.0), `track_liked` (+5.0), `track_replayed` (+2.5), `artist_followed` (+6.0), `track_added_to_playlist` (+3.5), `track_added_to_queue` (+2.0), `track_played_next` (+2.0).
- Negative signals: `track_skipped_early` (-2.5), `track_skipped_late` (-0.4), `track_unliked` (-3.0), `track_disliked` (-6.0).
- Hard filters: `artist_blocked`, `track_hidden_from_recommendations`.

## 2. Persistent Taste Profile (`UserTasteProfile`)
- Separates **long-term affinities** (`artistAffinities`, `genreAffinities`, `languageAffinities`) from **short-term session context** (`SessionContext` built from the last 6 tracks).
- Uses gentle time decay (`0.985–0.992`) so a brief session in a second language (e.g. Hindi) adapts the `sessionMix` row without erasing long-term multi-language preferences (e.g. Malayalam).
- Exposes `preferredLanguages`, `explorationWeight` (`0..1`), `learningPaused`, and profile reset via `GET/PUT /api/recommendations/profile`.

## 3. Hybrid Ranker, Diversity & Explanations (`TasteProfileRanker.ts`)
- Filters out `blockedArtists`, `hiddenTrackIds`, and `dislikedTrackIds`.
- Scores candidates across `long_term`, `session`, and `discovery` modes.
- Enforces an artist diversity cap (`maxPerArtist: 2` per row).
- Generates truthful `whyThisSong` explanations from the actual highest-contributing feature.

## 4. Offline Evaluation
`evaluateRecommendations()` computes `precisionAtK`, `recallAtK`, `ndcgAtK`, and `artistRepetitionRate` on time-ordered test cases in `server/src/__tests__/upgrade.test.ts`.
