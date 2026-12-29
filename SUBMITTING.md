# Put your app on the BenOS Genesis App Store

A BenOS app is **one HTML file**. If you can make a web page, you can make an app.
Publishing is free, and there is nothing to build or compile.

## 1. Make your app

Start from [`community/_template`](community/_template), or bring a page you already made.

- Keep everything inside `app.html`: your CSS, your JavaScript, your images.
  Outside scripts are not allowed. Google Fonts is fine.
- Make it work in a resizable window and on a phone.
- `localStorage` works, and BenOS keeps up to 2 MB per app.
- BenOS gives your app a small `window.BenOS` object (theme, notifications, saving files).
  The template shows how to use it.

## 2. Try it in BenOS

Add your HTML file to **Files** in BenOS and open it. It runs in the same sandbox as a
Store app. (The Demo does not run apps, so use an account.)

## 3. Send it in

**No GitHub account?** Use the [submission form](https://forms.gle/F1XBABRtLQkpTBE37).

**With a GitHub account** (you don't need to know Git):

### Step 1: Make up your app's id

**You invent it yourself. There is nothing to sign up for and nowhere to register it.**
It is only a unique name for your app, written like this:

```
com.yourname.yourapp
```

For example, Alex Kim's notes app could be `com.alexkim.notes`.
No company? Use your own name or a nickname. Use lowercase letters, numbers and hyphens,
with no spaces, at least three parts and up to 80 characters. It can never change.

You write it in two places, spelled exactly the same: **the name of your folder** (next step)
and the `id:` line inside `app.json5`.

### Step 2: Make your folder

On your computer, make a new folder and name it your id. Put these files in it:

```
com.alexkim.notes/
  app.html     your app (up to 1,500,000 bytes)
  app.json5    your app's name and description (up to 10,000 bytes, including comments)
  icon.png     optional, 64 to 2048 px, up to 300 KB
```

To get a starting `app.json5`, open [the template one](community/_template/app.json5),
press the **Download raw file** button, then fill it in
(see [Fill in your listing](#fill-in-your-listing)).

### Step 3: Make your own copy

Press **Fork** at the top of this repository, then **Create fork**.

### Step 4: Upload your folder

In **your copy**, click the folder named `community` in the list of files.
(It is a folder, not GitHub's "Community" page.) Then choose **Add file → Upload files**,
drag your whole folder in and press **Commit changes**.

Can't find it? Go straight there with this address, using your GitHub username:

```
https://github.com/YOUR-USERNAME/BenOS-Genesis-Apps/upload/main/community
```

**Only practicing?** Stop here. Your copy is yours, and nothing in it appears in BenOS.

### Step 5: Send it to us

Press **Contribute → Open pull request**. An automatic check reads your files and tells
you what to fix, if anything. On your first pull request, the check may wait until the
maintainer approves it.

Nothing appears in BenOS yet. The maintainer reviews your app first, and it only goes
into the Store if they accept it. Then no BenOS update is needed.
If it is just a test, put **TEST** in the pull request's title and it will not be accepted.

## Fill in your listing

Your `app.json5` starts from the template.
Replace every example, including the tagline and description.

- `name` and `developer` are 2–40 characters each. José and Иван are fine.
  Keep Latin letters separate from Cyrillic and Greek in each name.
- Choose a unique app name. Case, spaces and `. _ - : ' ’ !` are ignored.
  C++ and C# count as different names. Removed apps keep their names and ids.
- Use your own developer name. If someone already listed your work, ask the maintainer
  to link that name to your GitHub account.
- BenAI, BenOS and BenID are reserved words. Ben Osterman is fine.
  Benjamin Originals, Ben AI, Ben OS, Settings, Files, App Store and Mod Store
  are reserved names. Claude is reserved as a developer. Accents count the same for these checks.
- `tagline` is 1–80 characters and `description` is 1–2,000. Write your own text for both.
- Set `github_user` to your GitHub login without the leading at sign.
  Use numbers separated by dots for `version`, up to 20 characters.

## Updating your app

Raise `version` for **every change**, even a spelling fix (1.9 → 1.10).
Use a higher version than both the current listing and `registry.json`.
Only the owner can change or delete the folder. To bring an app back, use the
same account and id and raise the version again.

Keep `github_user` as published. Ask a maintainer about transfers or account renames.
The verified badge applies to one app at a time.

## Rules

- It must be your own work, or something you have the right to share.
- No tracking, password collection, crypto mining, or pretending to be another
  app, person or company.
- Ads are allowed, but they must not track people. Outside ad scripts do not work,
  because everything has to be inside your one file.
- Apps are free.
- Camera, microphone, location and notifications are asked for by BenOS while your app
  runs, and the person can say no.
- A passing automatic check does not guarantee acceptance. A person reviews every app.
- An app can be removed later if it breaks these rules.

By submitting, you confirm the points above and allow your app to be distributed
through the BenOS Genesis App Store. You keep ownership of it.

## Check before you send (optional)

With [Node.js](https://nodejs.org) 20 or newer, from a copy of this repository:

```
node tools/check.js community/org.example.notes
```
