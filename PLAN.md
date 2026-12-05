This plan is for a commenting system to be applied to articles, where users can comment anonymously on articles. The system is applied in the article.njk layout, and articles can opt-out with the front-matter field comments (default true)

# User view on article

**Creating a comment**: One field for name (optional) - if omitted, posted as "Anonymous". A large text field for writing the comment. Posting a comment requires Cloudflare Turnstile verification - without it, submitting fails. On success, the user sees a success notification.

On existing top-level comments, users can click a Reply button which pulls out the same controls and reply to that comment.

Comments are written in Markdown - HTML is escaped for security. Javascript, images, and page headings are deactivated. This project's markdown-it plugins shouldn't be used to render them either. Links are marked with rel nofollow ugc.

Comments show author, content, and posted date. Comments on the article appear in a tree view, with the newest comments appearing on top. Replies under each comment are shown oldest first, so they read as a conversation. On the top level, a maximum of 10 comments are shown with a Load More option - on each comment, a maximum of 5 replies are shown before having to load more.

If scripting is disabled, a noscript fallback comes into play.

## Admin view

If the user is admin authorized, they will see comments pending authorization, which will be marked as such. They will have a "approve" option to approve. All comments have a "delete" option to delete.

# Validation

The following rules apply both to the frontend which should give user feedback, and to the backend in case a user bypasses the frontend.

- Name: Maximum 50 characters
- Comments: Maximum 3,000 characters
- The article is verified to exist on the site (a GET request passes)
- For replies, the reply ID in the POST request is validated to exist, be on the same article, and be approved
- Comment submissions should be given a reasonable rate limit (say, 3 per minute)

# Database

The comment database will be implemented with Cloudflare D1 and contain these fields:

- ID: Unique comment ID, identity column (with PRIMARY KEY). Should always be ascending with time
- Submitted time: Timestamp
- Content: Raw content the user submitted
- Author: Author name field (NULL if it was left blank)
- Approved: Boolean, TRUE if has been approved by admin
- ReplyTo: If this is a reply, the replied comment's ID. If not, then NULL
- Article: URL of the page this comment was posted on

Table is indexed by article and ordered by ID - this makes it easy to fetch the required comments to load when the page does.

The table is also indexed by ID to make lookup of specific comments easy.

# Page Script

This script runs when any page with comments loads:

- Grabs comments for the article from the server with a GET request. The response also says whether the user is an admin, which determines whether to generate HTML for the admin or normal view
- Generates the comment section HTML and inserts it into the div with id "comments"
- Sets a callback on the comment submit button: sends a POST request to the server with the comment information and Cloudflare Turnstile token to update the table
- Sets callbacks on admin control buttons for similar

# Admin pages

## /admin/auth

Uses Cloudflare Access to allow the administrator to log in and obtain the authentication cookie (CF_Authorization). JS can't read the cookie, so the Worker verifies it (signature, issuer, audience) on every API request and tells the page whether the user is an admin.

## /admin/comments

A minimal (literally zero styling if possible) comment verification page. Uses a script to populate a table with the 50 most recent pending comments (with a Load More button at the bottom) - user name, content, article, submission date, and buttons to approve or delete.

# Server

Server code (worker/) uses Hono with Cloudflare D1. The Worker only runs for /api/*; everything else is static assets. POSTs from other origins are rejected to prevent CSRF. Admin authorization comes from the Cloudflare Access JWT, read from the Cf-Access-Jwt-Assertion header or the CF_Authorization cookie. The /api paths are not behind Access themselves, since Access would redirect anonymous readers to its login page.

## GET /api/comments?article=(path)

Returns `{ admin, comments }`: every approved comment on the article, plus pending ones when the user is an admin. Sent with `Cache-Control: private, no-store`.

## POST /api/comments

JSON body with article, name, content, replyTo, token (Turnstile token). Validates, rate limits, verifies the token, checks the article and reply parent, then adds a new pending comment to the database and emails me about it.

## POST /api/comments/admin

JSON body with action ("approve" or "delete") and id (comment id). Admin only. When a comment is deleted, all its replies are also deleted.

## GET /api/comments/pending?limit=(n)&before=(id)

The (limit) most recent pending comments across the site (default 50, max 100), older than the `before` id when given (for Load More). Admin only.
