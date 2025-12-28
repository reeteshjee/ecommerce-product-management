<?php

/**
 * Generate Sample Import CSV File
 * 
 * This script generates a CSV file with 500,000 sample product rows
 * that can be imported into the e-commerce platform.
 * 
 * Usage:
 *   php generate_sample_import.php [output_file] [rows]
 * 
 * Examples:
 *   php generate_sample_import.php
 *   php generate_sample_import.php sample_products.csv
 *   php generate_sample_import.php sample_products.csv 100000
 */

// Configuration
$defaultRows = 500000;
$defaultOutputFile = 'sample_products_import.csv';

// Parse command line arguments
$outputFile = $argv[1] ?? $defaultOutputFile;
$numRows = isset($argv[2]) ? (int)$argv[2] : $defaultRows;

// Validate number of rows
if ($numRows < 1) {
    echo "Error: Number of rows must be at least 1\n";
    exit(1);
}

// Sample data arrays for generating realistic products
$productNames = [
    'Premium', 'Deluxe', 'Professional', 'Standard', 'Basic', 'Advanced', 'Ultra', 'Pro',
    'Wireless', 'Smart', 'Digital', 'Analog', 'Portable', 'Compact', 'Heavy Duty', 'Lightweight'
];

$productTypes = [
    'Headphones', 'Keyboard', 'Mouse', 'Monitor', 'Speaker', 'Camera', 'Laptop', 'Tablet',
    'Phone', 'Watch', 'Charger', 'Cable', 'Adapter', 'Case', 'Stand', 'Mount',
    'Desk', 'Chair', 'Lamp', 'Fan', 'Heater', 'Router', 'Switch', 'Hub',
    'Battery', 'Power Bank', 'Screen Protector', 'Stylus', 'Dock', 'Hub', 'Drive', 'Storage'
];

$descriptions = [
    'High-quality product with excellent features',
    'Durable and reliable for everyday use',
    'Premium design with modern aesthetics',
    'Perfect for professionals and enthusiasts',
    'Affordable yet feature-rich solution',
    'Compact design with powerful performance',
    'Ergonomic design for comfort and efficiency',
    'Energy-efficient and environmentally friendly',
    'Compatible with all major devices',
    'Easy to use and maintain'
];

$priceRanges = [
    [9.99, 49.99],    // Budget
    [50.00, 149.99],   // Mid-range
    [150.00, 499.99],  // Premium
    [500.00, 1999.99], // High-end
];

/**
 * Generate a random product name
 */
function generateProductName(array $names, array $types): string
{
    $name = $names[array_rand($names)];
    $type = $types[array_rand($types)];
    $variant = rand(1, 9999);
    
    return "$name $type $variant";
}

/**
 * Generate a random SKU
 */
function generateSKU(int $index): string
{
    $prefix = ['PRD', 'ITM', 'PRO', 'SKU', 'ART'];
    $selectedPrefix = $prefix[array_rand($prefix)];
    
    return sprintf('%s-%06d', $selectedPrefix, $index);
}

/**
 * Generate a random description
 */
function generateDescription(array $descriptions, string $name): string
{
    $base = $descriptions[array_rand($descriptions)];
    return "$base. The $name offers exceptional value and performance.";
}

/**
 * Generate a random price
 */
function generatePrice(array $priceRanges): float
{
    $range = $priceRanges[array_rand($priceRanges)];
    $price = $range[0] + (mt_rand() / mt_getrandmax()) * ($range[1] - $range[0]);
    
    return round($price, 2);
}

/**
 * Generate stock quantity
 */
function generateStockQuantity(): int
{
    // 70% chance of having stock, 30% chance of low/out of stock
    if (rand(1, 100) <= 30) {
        return rand(0, 10); // Low or out of stock
    }
    
    return rand(11, 1000); // Normal stock levels
}

/**
 * Generate is_active status
 */
function generateIsActive(): string
{
    // 90% active, 10% inactive
    return rand(1, 100) <= 90 ? 'true' : 'false';
}

// Start generation
echo "Generating sample import file...\n";
echo "Output file: $outputFile\n";
echo "Number of rows: " . number_format($numRows) . "\n";
echo "Estimated file size: ~" . round($numRows * 150 / 1024 / 1024, 2) . " MB\n\n";

$startTime = microtime(true);

// Open file for writing
$handle = fopen($outputFile, 'w');
if (!$handle) {
    echo "Error: Cannot create output file: $outputFile\n";
    exit(1);
}

// Write CSV header
fputcsv($handle, ['name', 'sku', 'description', 'price', 'stock_quantity', 'is_active'], ',', '"', '\\');

// Progress tracking
$lastProgress = 0;
$progressInterval = max(1, floor($numRows / 100)); // Update progress every 1%

// Generate rows
for ($i = 1; $i <= $numRows; $i++) {
    $name = generateProductName($productNames, $productTypes);
    $sku = generateSKU($i);
    $description = generateDescription($descriptions, $name);
    $price = generatePrice($priceRanges);
    $stock = generateStockQuantity();
    $isActive = generateIsActive();
    
    // Write CSV row
    fputcsv($handle, [
        $name,
        $sku,
        $description,
        number_format($price, 2, '.', ''),
        $stock,
        $isActive
    ], ',', '"', '\\');
    
    // Show progress
    if ($i % $progressInterval === 0 || $i === $numRows) {
        $progress = round(($i / $numRows) * 100, 1);
        $elapsed = microtime(true) - $startTime;
        $rowsPerSecond = $i / $elapsed;
        $remaining = ($numRows - $i) / $rowsPerSecond;
        
        echo sprintf(
            "\rProgress: %s%% (%s / %s rows) | Speed: %s rows/sec | ETA: %s sec",
            $progress,
            number_format($i),
            number_format($numRows),
            number_format($rowsPerSecond, 0),
            number_format($remaining, 0)
        );
        
        // Flush output
        flush();
    }
    
    // Flush buffer every 1000 rows to prevent memory issues
    if ($i % 1000 === 0) {
        fflush($handle);
    }
}

// Close file
fclose($handle);

$endTime = microtime(true);
$totalTime = $endTime - $startTime;
$fileSize = filesize($outputFile);

echo "\n\n";
echo "✓ File generated successfully!\n";
echo "  File: $outputFile\n";
echo "  Size: " . round($fileSize / 1024 / 1024, 2) . " MB\n";
echo "  Rows: " . number_format($numRows) . "\n";
echo "  Time: " . round($totalTime, 2) . " seconds\n";
echo "  Speed: " . number_format($numRows / $totalTime, 0) . " rows/second\n";
echo "\n";
echo "You can now import this file through the web interface:\n";
echo "  1. Go to Products > Import\n";
echo "  2. Select the file: $outputFile\n";
echo "  3. Choose import mode (ignore_duplicates or update_existing)\n";
echo "  4. Click Import\n";
echo "\n";

