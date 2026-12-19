<?php
// Copy to config.php in the private directory. Keep the real file out of Git.
return [
    'origin' => 'https://example.org', // Scheme and hostname only, no trailing slash.
    'user' => '',                     // Account allowed by your host's Directory Privacy.
    'dsn' => 'mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4',
    'db_user' => '',
    'db_password' => '',
];
