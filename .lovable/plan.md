# হারানো ৪০টি পরিবর্তন ফেরত আনা

## কী হয়েছে
২৫ নভেম্বরের পর করা ৪০টি পরিবর্তন মূল কোডে আর নেই। কোডটা একটা পুরোনো backup ("backup 1") থেকে আবার শুরু হয়েছিল, তাই নিচের জিনিসগুলো হারিয়ে গেছে। এগুলো এখনো একটা backup শাখায় সংরক্ষিত আছে, মোছা হয়নি।

তিনটি অভিযোগই সত্য:
1. কর্মী বা login মোছার আগে R2-তে যাচাই করা backup আর নেওয়া হয় না।
2. সকালের alert email শুধু "Active" কর্মী দেখে; Deployed/On Leave বাদ, CSOC/CoreTrade, 60/30/15/7/3/2/1/0 দিনের reminder, availability check, company অনুযায়ী mailbox ও delivery log নেই।
3. Audit Logs পাতা R2-তে রাখা পুরোনো history দেখায় না।

এর সঙ্গে আরও হারিয়েছে: project Active/Completed ও search, প্রতি site check-in দূরত্বের বৃত্ত, GPS দিয়ে site assign ও দুপুরের Available নিয়ম, ২ বছরের attendance archive, manual cleanup, dormitory audit, IPA থেকে P-File/বেতন ($18/দিন, $3 OT) ও joining date, signed contract upload, AI Brain timeout ঠিক করা।

## কী করব
1. backup শাখা থেকে ওই ৪০টি পরিবর্তন বর্তমান কোডে আবার যোগ করব।
2. পরে যা বদলানো হয়েছে তা রেখে দেব: Mapbox থাকবে না (শুধু Google ও OpenStreetMap), Chat Brain-এর ঠিক করা, VPS/Node-এর sw.js, health route, আলাদা Chat Brain ঠিকানা।
3. যেখানে দুটো মেলে না সেখানে নতুন কোড রাখব, তবে হারানো সুবিধাগুলো ফেরত আনব।
4. Database migration (0068–0079 ইত্যাদি) আবার চালাব না; শুধু কোড ফেরত আসবে। কোনো migration না থাকলে আলাদা করে জানাব।
5. সব test ও build চালাব, তারপর delete-এর backup, alert email ও Audit Logs পাতা পরীক্ষা করব।

## Technical details
- Source: `origin/lovable-backup-main-1795860835`, merge-base `0296c6e`, tip `eb49b50` (40 commits).
- Apply as file-level restore (`git restore --source=eb49b50` per file / manual 3-way reconciliation) since cherry-pick/merge are unavailable; reconcile with HEAD-only commits 7374853..5086f09 (Node/VPS adapter, supabase-config, sw.js route, chatbot parser, Mapbox removal).
- Key files: `src/routes/api/public/employee-delete.ts`, `audit-log.ts`, `src/lib/archive.server.ts`, `src/lib/audit-r2.server.ts`, `src/core/{alert-recipients,expiry-reminders,availability-audit,audit-r2-keys}.ts`, `send-alerts.ts`, `user-admin.ts`, `store.ts`, `audit-log-data.ts`.
- Restored hardcoded Supabase URLs must route through `src/lib/supabase-config.ts`; no `cloudflare:*` imports outside the SMTP adapter; no Mapbox references.
