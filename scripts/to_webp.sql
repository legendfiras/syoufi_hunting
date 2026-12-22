UPDATE products
SET data = replace(replace(replace(data, '.jpeg', '.webp'), '.jpg', '.webp'), '.png', '.webp')
WHERE data LIKE '%.jpg%' OR data LIKE '%.jpeg%' OR data LIKE '%.png%';

UPDATE kv
SET value = replace(replace(replace(value, '.jpeg', '.webp'), '.jpg', '.webp'), '.png', '.webp')
WHERE value LIKE '%.jpg%' OR value LIKE '%.jpeg%' OR value LIKE '%.png%';
