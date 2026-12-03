# Release Risk Register

| ID | Risk | Severity | Mitigation / Status |
| :--- | :--- | :--- | :--- |
| R-01 | Single-writer SQLite contention if horizontally scaled across multiple API replicas | P1 | Deploy API Gateway as a single-writer instance with persistent volume; migrate to PostgreSQL before multi-replica scaling. |
| R-02 | Live Supabase PostgreSQL RLS not yet verified against live multi-user Supabase project | P1 | SQLite tenant isolation verified; live Supabase RLS drill documented in `LIVE_INTEGRATION_VERIFICATION.md`. |
| R-03 | Live Exotel/Twilio PSTN audio & DLT compliance unverified without carrier credentials | P1 | Mocked HTTP/WS verified; live call checklist documented. |
| R-04 | Live Razorpay Test/Live checkout & webhook delivery unverified without merchant keys | P1 | Signature verification & state machine verified with mocked adapter; live test-mode checklist documented. |
| R-05 | Live Google Calendar / Cal.com OAuth connections unverified without developer app credentials | P2 | OAuth flow, PKCE, and FreeBusy/booking adapters verified with mocks. |
