# Exercise library: initial release decisions

## Data model

- Exercises use stable Benchless UUIDs and readable unique slugs. Each row has a single browse category, exercise type, authored summary and ordered instruction steps, optional difficulty and movement descriptors, a publication state, catalogue version, and a source record.
- Browse categories are Upper body, Lower body, Core, Cardio & conditioning, Mobility, and Full body. Exercise type is a separate controlled vocabulary: Strength, Cardio, Conditioning, Mobility, Flexibility, and Plyometric.
- Muscle groups and equipment are controlled vocabularies with many-to-many exercise relationships. Muscle relationships distinguish primary and secondary. Equipment relationships distinguish required and optional; multiple required items mean the movement needs all of them.
- Movement pattern, laterality, and impact are descriptive discovery attributes. They do not determine injury safety. Other proposed attributes (body position, loading type, complexity) are not in v1 because no current screen or rules service needs them.
- Media is a separate table with per-asset attribution and license fields. The initial catalogue has no media rows: no third-party exercise images or videos are redistributed.
- Source records preserve whether content is original or external, attribution, license, and URL. External IDs are nullable because the initial release contains original Benchless-authored entries.

## Source and release

The v1 seed contains 75 distinct common movements authored for this product. It imports no third-party instructions or media. Each row has basic setup and movement cues, not a clinician review or a medical-safety assessment. The source record is Benchless editorial. The catalogue must not label a movement safe, adapt a user's plan, or unlock a restricted movement; those decisions belong to a separately reviewed deterministic rules service.

## Access and querying

Catalogue tables are readable only to authenticated users; no mobile write policy is created. Published exercises have indexes for name, category, version, muscle, and equipment queries. Client pages are ordered by name and fetched in pages of up to 100 rows, enough for the initial catalogue while retaining pagination as it grows. A successful page is cached on-device for offline browsing, and cached content is identified as local data.

The app currently applies search and selected filters over loaded pages. The database schema supports indexed relational filtering, but a future server-side query/RPC should be added if the catalogue grows enough to make client-side filtering on loaded pages inadequate.
