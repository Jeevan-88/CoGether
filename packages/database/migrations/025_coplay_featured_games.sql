-- Seed the 7 featured original games so leaderboards/favorites resolve
-- instead of GAME_NOT_FOUND (HTTP 404 in the leaderboard popup).
INSERT INTO coplay.games (id, title, description, category, thumb_url, game_url, is_multiplayer, tags, active)
VALUES
  ('metro-rush','Metro Rush','Flagship 3D endless runner on a sunset metro line.','Racing','/games/covers/metro-rush.webp','builtin:metro-rush',TRUE,ARRAY['3d','racing','multiplayer'],TRUE),
  ('pen-fight-3d','Pen Fight 3D','School-desk classic in 3D. Flick your pen, knock theirs off.','Casual','/games/covers/pen-fight-3d.webp','builtin:pen-fight-3d',TRUE,ARRAY['3d','multiplayer','casual'],TRUE),
  ('penguin-knockout','Penguin Knockout','Dash into rivals on shrinking ice. Last penguin standing wins.','Casual','/games/covers/penguin-knockout.webp','builtin:penguin-knockout',TRUE,ARRAY['multiplayer','casual'],TRUE),
  ('seven-stones','Seven Stones','Lagori: smash the stack, rebuild it before the fielder tags you.','Casual','/games/covers/seven-stones.webp','builtin:seven-stones',TRUE,ARRAY['casual','multiplayer'],TRUE),
  ('lantern-dash','Lantern Dash','Endless runner through a lantern-lit night.','Racing','/games/covers/lantern-dash.webp','builtin:lantern-dash',TRUE,ARRAY['racing','casual'],TRUE),
  ('monsoon-circuit','Monsoon Circuit','Rain-soaked racing against five rivals.','Racing','/games/covers/monsoon-circuit.webp','builtin:monsoon-circuit',TRUE,ARRAY['racing','multiplayer'],TRUE),
  ('kindred-elements','Kindred Elements','Combine elements into fifty discoveries.','Casual','/games/covers/kindred-elements.webp','builtin:kindred-elements',TRUE,ARRAY['casual','multiplayer'],TRUE)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title, description = EXCLUDED.description,
  category = EXCLUDED.category, thumb_url = EXCLUDED.thumb_url,
  game_url = EXCLUDED.game_url, is_multiplayer = EXCLUDED.is_multiplayer,
  tags = EXCLUDED.tags, active = TRUE, updated_at = NOW();
