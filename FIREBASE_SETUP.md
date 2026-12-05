# Firebase authentication setup

The web client uses Firebase Authentication and the default Firestore database. The web SDK configuration is public client configuration; never add a service-account key or other server credential to `public/`.

## Enable email and password sign-in

In Firebase Console, open **Authentication → Sign-in method** and enable **Email/Password**.

## Bootstrap the first administrator

Admin privileges cannot be granted by public signup or by client-side Firestore writes.

1. Submit an account request through the site using the intended owner email and a management role.
2. In **Authentication → Users**, copy that account's UID.
3. In **Firestore Database → Data**, create an `admins/{uid}` document for that UID. The document may contain a simple field such as `createdBy: "console"`; its existence is the admin marker.
4. Edit `users/{uid}` and set `role` to `super_admin` and `status` to `active`.
5. Sign in with that account. The admin marker and profile can only be changed through Firebase Console.

To approve another account, change its `users/{uid}.status` to `active` in Firebase Console after the admin marker has been created.

## Firestore rules

`firestore.rules` allows a signed-in user to create only their own pending profile and (for students) initial admission request. Users can read their own profile and admission; privileged changes require an admin marker. Attendance records and their immutable audit events are restricted to administrators. Attendance records use a deterministic date-and-student document ID to prevent duplicate daily entries, validate the attendance fields and timestamps, and cannot be deleted through the client. Other collections are denied until their rules are deliberately added.

The existing Supabase project and its data have not been modified. The login and dashboard entry pages no longer load the Supabase client.
