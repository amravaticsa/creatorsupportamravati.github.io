# CSA Firebase setup

The static website remains hosted on GitHub Pages. Firebase is used only for Google sign-in, article likes/comments, and live online-session presence.

## 1. Create the Firebase project
1. Open https://console.firebase.google.com/ and create a project for Creator Support Amravati.
2. Add a Web App in Project settings.
3. Copy the Firebase web configuration into `assets/js/firebase-config.js`. Replace every `PASTE_...` value. The web config is designed to be public; never paste a service-account private key here.

## 2. Enable Google sign-in
1. Open Authentication > Sign-in method.
2. Enable Google and save.
3. In Authentication > Settings > Authorized domains, add `creatorsupportamravati.in` and `www.creatorsupportamravati.in` if the www host is used.

## 3. Create Firestore
1. Open Firestore Database and create a database.
2. Open Rules and publish the contents of `firebase/firestore.rules`.

## 4. Create Realtime Database
1. Open Realtime Database and create a database.
2. Copy its exact Database URL into `databaseURL` in `assets/js/firebase-config.js`.
3. Open Rules and publish the contents of `firebase/database.rules.json`.

## 5. Verify
1. Wait for the GitHub Pages deployment after the config file is committed.
2. Open an article page, confirm the online count changes, sign in with Google, test a Like and post a short test comment.
3. Confirm the same Like/comment appears in a second browser session.


## Custom package enquiry management
- The Digital Marketing page saves custom package requests to Firestore collection `csaCustomPackageEnquiries` only after the customer enters a name and phone number and checks the consent box.
- The customer is then directed to WhatsApp with the selected requirements. The Firestore record is created before the WhatsApp handoff.
- The verified admin account `amravati.csa@gmail.com` can review the latest 100 records in `analytics-dashboard.html` and update the status to New, Contacted, Quoted, Won or Lost.
- IMPORTANT: Publish the updated `firebase/firestore.rules` in Firebase Console > Firestore Database > Rules. GitHub commits do not publish Firebase security rules. Until the new rules are published, public submissions and admin enquiry listing will be rejected by Firestore.
- The public create rule validates the submitted fields and limits their lengths, but it is not a substitute for Firebase App Check or abuse monitoring. Enable App Check for the web app before high-volume public promotion and review unusual submission activity.

## Comment moderation
- The public comment list is readable by visitors. Posting requires a signed-in, verified Google account.
- The account `amravati.csa@gmail.com` is configured as the CSA moderator in the website code and Firestore rules. Sign in with this exact verified Google account to see **Delete comment** controls on every article.
- Authors can delete their own comments. The CSA moderator can delete any comment.
- IMPORTANT: Updating `firebase/firestore.rules` in GitHub does not automatically publish the rules to Firebase. After pulling this change, open Firebase Console > Firestore Database > Rules, replace the editor contents with the current `firebase/firestore.rules` file, and click **Publish**. Until this is published, the admin delete controls may appear but Firebase can reject the delete.
- Review public comments regularly. Remove spam, personal information, misleading claims, and copyright-infringing material promptly.

## Data model
- Firestore: `csaArticles/{articleId}/likes/{uid}`
- Firestore: `csaArticles/{articleId}/comments/{commentId}`
- Firestore: `csaCustomPackageEnquiries/{enquiryId}` — customer-consented custom digital marketing package enquiries. Public create is restricted by field/type/length checks; only the verified CSA admin can read, update status or delete.
- Realtime Database: `presence/{randomSessionId}`, `stats/*`, and `stats/sharesByPath/{articleId}`

Article page views are recorded under `stats/pageViewsByPath/{articleId}` and share clicks under `stats/sharesByPath/{articleId}`. Share clicks are approximate (one count per browser session per article), not verified unique shares. The presence counter represents connected browser sessions and is approximate; it is not a verified count of unique human visitors. Public comments and display names are visible to other visitors. Review the privacy policy before enabling these features.


## Engagement deployment checklist
- Publish `firebase/firestore.rules` in Firebase Console > Firestore Database > Rules for Google sign-in Likes and verified-account Comments.
- Publish `firebase/database.rules.json` in Firebase Console > Realtime Database > Rules for live visitor totals, page views and article share counters.
- The repository commit alone does not publish Firebase rules. The public website can deploy from GitHub Pages, but Firestore/Realtime Database rules must be published in Firebase Console.
