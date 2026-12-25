// Backward-compatible entry point.
// Imports HSK 3.0 vocabulary from HSK1_3.0.csv through HSK3_3.0.csv.
// The generated SQL replaces imported HSK1-4 vocabulary without changing
// teacher-created vocabulary or existing short sentences.
require('./convert_hsk');
