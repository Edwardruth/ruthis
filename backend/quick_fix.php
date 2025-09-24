<?php

// Quick fix script to create the missing table
$dbPath = __DIR__ . '/database/database.sqlite';

// Check if SQLite extension is available
if (!extension_loaded('sqlite3')) {
    echo "SQLite3 extension not available. Trying alternative approach...\n";
    
    // Try to use PDO with SQLite
    if (extension_loaded('pdo_sqlite')) {
        echo "PDO SQLite available. Creating table...\n";
        
        try {
            $pdo = new PDO("sqlite:$dbPath");
            $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            
            // Create the table
            $sql = "CREATE TABLE IF NOT EXISTS personal_access_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tokenable_type VARCHAR NOT NULL,
                tokenable_id INTEGER NOT NULL,
                name VARCHAR NOT NULL,
                token VARCHAR NOT NULL,
                abilities TEXT,
                last_used_at DATETIME,
                expires_at DATETIME,
                created_at DATETIME,
                updated_at DATETIME
            )";
            
            $pdo->exec($sql);
            echo "Table created successfully!\n";
            
        } catch (PDOException $e) {
            echo "Error: " . $e->getMessage() . "\n";
        }
    } else {
        echo "Neither SQLite3 nor PDO SQLite available.\n";
        echo "Please install SQLite extension or use Docker.\n";
    }
} else {
    echo "SQLite3 extension available. Creating table...\n";
    
    $db = new SQLite3($dbPath);
    
    $sql = "CREATE TABLE IF NOT EXISTS personal_access_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tokenable_type VARCHAR NOT NULL,
        tokenable_id INTEGER NOT NULL,
        name VARCHAR NOT NULL,
        token VARCHAR NOT NULL,
        abilities TEXT,
        last_used_at DATETIME,
        expires_at DATETIME,
        created_at DATETIME,
        updated_at DATETIME
    )";
    
    $db->exec($sql);
    echo "Table created successfully!\n";
    $db->close();
}
