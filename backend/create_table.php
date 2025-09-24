<?php

// Simple script to create the personal_access_tokens table
$dbPath = __DIR__ . '/database/database.sqlite';

try {
    // Create PDO connection
    $pdo = new PDO("sqlite:$dbPath");
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    echo "Connected to SQLite database successfully.\n";
    
    // Check if table exists
    $stmt = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name='personal_access_tokens'");
    $tableExists = $stmt->fetch();
    
    if (!$tableExists) {
        echo "Creating personal_access_tokens table...\n";
        
        $sql = "CREATE TABLE personal_access_tokens (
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
    } else {
        echo "Table already exists.\n";
    }
    
    // Test the table
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM personal_access_tokens");
    $result = $stmt->fetch();
    echo "Table test successful. Current records: " . $result['count'] . "\n";
    
} catch (PDOException $e) {
    echo "Error: " . $e->getMessage() . "\n";
}


