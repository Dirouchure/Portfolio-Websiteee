const jwtSecret = process.env.JWT_SECRET;
const placeholderSecrets = new Set([
  'change_this_to_a_long_random_secret_in_production',
  'your_jwt_secret_key_change_this_in_production',
  'your_secret_key_here',
  'portfolio_jwt_secret_key_2026',
]);

if (!jwtSecret || jwtSecret.length < 32 || placeholderSecrets.has(jwtSecret)) {
  throw new Error('Set JWT_SECRET in backend/.env to a random secret of at least 32 characters.');
}

module.exports = jwtSecret;
