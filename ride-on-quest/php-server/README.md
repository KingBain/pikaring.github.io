# Ride on Quest on shared hosting

Run a private, single-account installation from your existing game files. The browser and the PHP service use the same HTTPS address. MySQL or MariaDB stores ghost routes, race results and optional ride summaries. Game progress still lives in your browser. **Back up both after riding.**

No Node.js, Composer, SSH, scheduled task or background process is required on the host. Keep a full copy of the checkout on your computer. The [local server](../local-server/README.md) is the fallback if your hosting goes away.

## Set up in cPanel

Use a dedicated HTTPS hostname where possible. You need 64-bit PHP with [PDO MySQL](https://www.php.net/manual/en/ref.pdo-mysql.php), an InnoDB database and a private directory outside all website roots that PHP can read. PHP 8.4 is the tested version. The web server must pass the authenticated username to PHP and allow GET, POST and DELETE.

1. Create `public_html/cycle/`. Enable HTTPS and protect this folder using [Directory Privacy](https://docs.cpanel.net/cpanel/files/directory-privacy/). Create one web login with a unique password. Require HTTPS at the host before the password prompt.
2. Create an empty database and a separate database user. In phpMyAdmin select the database and import [private/schema.sql](private/schema.sql) once with your administrative account. Give the runtime user SELECT, INSERT, UPDATE and DELETE on this database only. Include any account prefix cPanel adds to the database and user names.
3. Use File Manager or SFTP to put the files in the locations below. Only the PHP entry point belongs in the password-protected web folder. Keep the original `play` folder intact, including its assets, fonts and notices.

| Source in this checkout | Example destination on the host |
| --- | --- |
| `ride-on-quest/play/` | `/home/ACCOUNT/ride-on-quest/play/` |
| `ride-on-quest/php-server/private/` | `/home/ACCOUNT/ride-on-quest/php-server/private/` |
| `ride-on-quest/php-server/public/index.php` | `/home/ACCOUNT/public_html/cycle/index.php` |

4. In the private directory, copy [config.example.php](private/config.example.php) to `config.php`. Set `origin` to your exact HTTPS origin, for example `https://example.org`, with no path or trailing slash. Set `user` to the Directory Privacy login. Set `dsn` to your provider's database host and database name, leaving `charset=utf8mb4` in place. Enter the database credentials in `db_user` and `db_password`. Keep this file private and out of Git.
5. The default `$root` in [index.php](public/index.php) expects `ride-on-quest` beside the document root. For a different layout, set it to the absolute private directory, for example `$root = '/home/ACCOUNT/ride-on-quest';`. This must be outside **all** public website directories, including the parent domain's root.
6. In a private browser window open `https://example.org/cycle/index.php/health`. Expect a login prompt, then `{"ok":true,"races":true}`. If it returns data anonymously, stop and check the directory protection. Open `https://example.org/cycle/` in your regular browser and choose **Try without trainer** for a first ride. Use this address for the game as well as the service.

## Move your progress

On the original site in the browser profile you ride with, choose **Settings → Export save data**. Save that JSON file somewhere safe. On the private site use **Settings → Import save data**. Import replaces the current browser profile's game data, so export any existing progress there first.

A nonempty **Server URL** changes to your private address automatically. A blank URL stays blank and disables sharing and reports. To re-enable them, enter `https://example.org/cycle/index.php`. Automatic uploads can also be disabled separately. The original service's records and other players' ghosts are separate.

## Back up and restore

Wait for the ride summary and the normal activity download to finish. Select **Settings → Download save and database**. The browser creates a ZIP with two files.

- `save.json` is the current browser's normal export, including progression, personal ghosts and sharing keys. The browser builds it locally. In-progress rides and third-party logins are excluded.
- `database.sql` contains the schema and a consistent snapshot of both server tables across browser profiles. It includes hashed keys and may contain health summaries.

Store the ZIP privately off the host. Back up each browser profile you use. Keep your full checkout, configuration and downloaded FIT activities separately. The ZIP is unencrypted. For large databases, export the database separately in phpMyAdmin if host timeouts or browser memory limit the ZIP download.

To recover, keep the old database intact and create a **new empty database**. Import `database.sql` in phpMyAdmin in place of the initial schema. Grant the runtime user access, update `config.php` and check `/cycle/index.php/health`. Then import the matching `save.json` in Settings. Use the same hostname and path when possible because ghost deletion keys are indexed by server URL. Test a monthly report or check your personal ghosts before retiring the old copy.

## What stays private

- The game runs in your browser. The PHP service checks the web login and restricts browser requests to the configured origin. It serves files from the existing checkout without changing them on disk.
- Your account can access all shared routes, race results and the database export. The client hides ghosts it uploaded itself. This is a personal installation. Keep the web password to yourself.
- Adventure logs and monthly reports use English or Japanese templates. The service formats the submitted facts without saving the text or contacting an AI provider. Mode A keeps ride summaries in your browser. Mode B also stores aggregate metrics such as power and heart rate in the database. The API discards raw sensor samples.
- Database rows stay until removed. The game remembers only the most recent 100 ghost deletion keys per URL. Older server rows can be managed through phpMyAdmin. Deleting live records leaves existing backups intact. Your provider may retain its own access logs and backups.
- Native FIT/ZIP export still works. Strava uploads are manual. The service has no itch.io login or purchase verification. Keep the game files private and review the [author's terms](../terms.html).

## Troubleshooting

- **404 after index.php** — Ask your host to allow path info for PHP. On Apache, try `AcceptPathInfo On` in the protected folder's `.htaccess` if supported. For PHP-FPM hosts with mod_rewrite, the following optional lines route requests to the same entry point. Preserve the existing Directory Privacy directives.

  ```apache
  RewriteEngine On
  RewriteRule ^index\.php/ index.php [END,DPI]
  ```

- **403 after login** — Check HTTPS, the exact hostname, the configured web login and whether the host passes `REMOTE_USER` or `REDIRECT_REMOTE_USER` to PHP. Avoid using an unverified request header as the username.
- **500 or 503** — Check the PHP error log, private file paths and permissions, PDO MySQL, database credentials and both imported tables.
- **Removing a ghost fails** — Check whether the host permits DELETE on the protected path and that the same browser save and service URL are in use.

## Optional developer checks

Run against a disposable installation with the full client files. The tests write temporary records, exercise deletion and read a snapshot. Set `RQ_TEST_URL` to the HTTPS base ending in `/cycle/index.php` and supply `RQ_TEST_USER` and `RQ_TEST_PASSWORD` as environment variables. Run this from the repository root on a development machine with Node.js 24.

```sh
node --test ride-on-quest/php-server/tests/integration.test.mjs
```

Tested with Apache 2.4, PHP 8.4 and MariaDB 11.8. The MySQL dialect uses standard InnoDB tables and PDO prepared statements. Oracle MySQL has not been tested separately.
