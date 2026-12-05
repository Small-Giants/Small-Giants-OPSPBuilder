# Goal Tracking Rollout

Order of operations for going live and retiring Workleap.

## Before anything ships

- [ ] Upgrade the Firebase project to **Blaze**. Cloud Functions will not deploy
      on Spark, and everything in Phases 5 to 7 depends on them. Set a budget
      alert at the same time.
- [ ] Store the credentials in Secret Manager:
      `firebase functions:secrets:set CLICKUP_API_TOKEN` and
      `firebase functions:secrets:set RESEND_API_KEY`.
- [ ] Push needs no setup: without `NEXT_PUBLIC_FIREBASE_VAPID_KEY`, Firebase
      uses its default web push key.
- [ ] Email is off unless `EMAIL_NOTIFICATIONS=true` in the functions `.env`
      file and `NEXT_PUBLIC_EMAIL_NOTIFICATIONS=true` in the app build. The
      Small Giants deployment leaves both off. To turn email on for a client
      deployment, verify the `EMAIL_FROM` domain in the Resend dashboard and
      publish its DKIM and SPF records first; Resend returns a 403 for any
      unverified sending domain.
- [ ] `npm run verify` passes: typecheck, functions build, app tests, functions
      tests.
- [ ] `npm run test:rules` passes. It needs a JDK on PATH for the Firestore
      emulator.

## Deploy order

Rules and indexes first, then functions, then hosting. Deploying hosting first
would put a UI in front of users that the backend cannot yet serve.

```
npm run deploy:rules
npm run deploy:functions
npm run deploy:hosting
```

Call the `health` callable once from a signed-in browser to confirm the Blaze
upgrade, the deploy pipeline, and the callable auth path all work.

## Data setup

1. **Teams.** Admin, Teams. Create every team and name a
   leader for each. Nothing else works properly without this: team goals
   have nowhere to live, the manager view is empty, and the leader write
   permission has nothing to match against.
2. **User assignment.** User Management page. Give every active person a team and a
   manager.
3. **Existing OPSP data.** Dry run first, always:
   ```
   npm run migrate:goals -- --year 2026
   npm run migrate:goals -- --year 2026 --commit
   ```
   The migration never deletes or mutates the source `priorities` and `rocks`
   documents, and `--rollback` removes everything it created.
4. **Workleap.** Export goals to CSV, then:
   ```
   npm run import:workleap -- --file ./workleap-export.csv --year 2026
   npm run import:workleap -- --file ./workleap-export.csv --year 2026 --commit
   ```
   Read the dry-run warnings before committing. Unmatched owner emails and
   unknown team names are reported per row.
5. **Re-parent the imports.** Workleap has no annual layer, so imported goals
   arrive as team and individual goals with no company initiative above
   them. Open Company Initiatives and attach them. The "Not linked to a priority"
   panel at the bottom of that page lists exactly what still needs doing.

## UAT checklist

Run through this as a normal user, not as an admin, and then again as an admin.

**Goal tree**
- [ ] Create a company initiative, a team goal under it, and an individual
      goal under that.
- [ ] The annual rollup reads `0/1 met` and the bar is empty.
- [ ] Complete every quarter on the team goal; the company initiative flips
      to met.
- [ ] Delete a goal that has children; the children move up to its parent rather
      than disappearing.
- [ ] The "Not linked to a priority" panel catches a team goal with no
      parent.

**Measurement**
- [ ] A numeric goal with a $10m annual target splits to $2.5m per quarter.
- [ ] Overriding Q3 to $4m and the rest to $2m still totals $10m.
- [ ] A point-in-time goal reports the latest quarter as the annual number, not
      the sum.
- [ ] A quarter past its midpoint and behind target shows as at risk.

**Permissions**
- [ ] A person who is neither owner, contributor, nor team leader sees a
      goal but has no edit or delete buttons.
- [ ] That same person is actually blocked by the rules, not just by the UI.
      Confirm with `npm run test:rules`.
- [ ] A non-admin cannot open Admin, Teams, or Integrations.

**ClickUp**
- [ ] Test connection succeeds against the real workspace.
- [ ] Sync people from ClickUp on the User Management page adds members without an
      account as "ClickUp · not signed in" users; running it again adds no
      duplicates. They show in the goal and rock pickers marked ClickUp.
- [ ] Give a placeholder a team, then sign in as that person: the account
      has the team and the goals that name them.
- [ ] With the goal location set, saving a new team goal creates its
      task with the SMART description and the four RACI People fields filled.
      Editing the goal afterwards only fills fields that are empty in ClickUp;
      a description, date, or person set in ClickUp is never overwritten or
      removed. People added on the goal are added to the RACI fields. A
      description without the goal statement gets it added on top, labelled
      Added by OPSP app, with the original text kept below.
- [ ] An OPSP Rock Plan comment shows on the goal card as waiting for approval
      and changes nothing yet.
- [ ] Replying "Approved" in ClickUp as the Accountable person, then syncing,
      creates the rocks with quarters, assignees, and due dates.
- [ ] A monthly recap approved with the app's Approve button sets the goal's
      status, completed quarters, and (for numeric goals) actuals on the next
      sync, and imports a newly listed rock.
- [ ] A Responsible person sees no Approve button, and an "Approved" reply from
      them in ClickUp is ignored.
- [ ] A ClickUp-only person named on a goal is switched to their account when
      they first sign in.
- [ ] A non-admin cannot run the sync or edit check-ins on a linked goal.
- [ ] A hand-entered target survives a sync unchanged.
- [ ] Revoking the token produces a clear error on the goal and in the sync log,
      and notifies admins.

**Notifications**
- [ ] Assigning a goal lands in the new owner's in-app inbox and pushes to
      their devices.
- [ ] Editing your own goal does **not** notify you.
- [ ] Marking a goal complete notifies the owner, contributors, and the
      team leader once each.
- [ ] The bell menu offers **Turn on notifications**; tapping it shows a
      "Notifications are on" test notification.
- [ ] On an iPhone in Safari, the bell explains Add to Home Screen. After
      installing, notifications can be turned on from the Home Screen app.
- [ ] A push arriving while the app is open shows as an in-app toast, not a
      second system notification.
- [ ] Tapping a push opens the app on the right view.
- [ ] Signing out stops pushes to that device.
- [ ] Weekly digest mode suppresses immediate push but keeps the inbox.

**Exports and rollups**
- [ ] The Goal Tree section appears in the PDF export with quarterly values.
- [ ] Executive Summary shows the goal rollup and the at-risk count.
- [ ] The Weekly Meeting agenda has a Goals step that can record a check-in.

## Hypercare

Keep the first two weeks deliberately noisy:

- Watch `firebase functions:log` daily for `Notification dispatch failed` and
  `ClickUp sync failed for goal`.
- Check Admin, Integrations for partial syncs. A partial sync means some goals
  updated and some did not, which is easy to miss.
- Leave Workleap read-only rather than deleting it until a full quarter has
  closed in the OPSP. The first quarter-end is the real test.

## Rollback

Every data step is reversible:

```
npm run import:workleap -- --rollback --commit
npm run migrate:goals -- --year 2026 --rollback --commit
```

Neither touches hand-created goals. Both only remove documents they wrote,
identified by their `migratedFrom` stamp.
