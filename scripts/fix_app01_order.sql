UPDATE products
SET data = json_set(
  data,
  '$.image', 'uploads/apparel/app01-2.webp',
  '$.description', 'A sleeveless hunting vest in a tree-and-leaf camouflage. Solid green covers the shoulders and the pocket flaps, with shell loops on the lower pockets. The back is green mesh with a game pocket.',
  '$.variants[0].image', 'uploads/apparel/app01-2.webp',
  '$.variants[1].image', 'uploads/apparel/app01-1.webp',
  '$.updatedAt', '2026-11-29T22:30:00.000Z'
)
WHERE id = 'app01';
