/** tbIAM product row so SSO can attach roles. Provider rows stay an operator insert per realm. */
export const statements = [
  `INSERT INTO cybersio."products" (code, name, description)
   VALUES ('tbiam', 'tbIAM', 'tbIAM')
   ON CONFLICT (code) DO NOTHING`,
];
