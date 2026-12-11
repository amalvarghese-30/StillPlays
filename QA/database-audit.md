# StillWorks Music — Database Audit

- **Engine:** MongoDB (`stillworks_music`), 18 Mongoose models.
- **Verified Operations:** Isolated test users (`qa_user_a_*`, `qa_user_b_*`), Playlist CRUD, UserPreferences upsert/read, SearchHistory create/delete, and full teardown in `afterAll` without affecting production user data.
- **Note:** Mongoose emits a deprecation notice for `{ new: true }` in `findOneAndUpdate` calls (`returnDocument: 'after'` recommended in a future cleanup).
