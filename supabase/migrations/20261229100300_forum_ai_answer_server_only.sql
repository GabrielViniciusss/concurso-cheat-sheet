-- The "Resposta da IA" mark (forum_posts.ai_answer) was set by the publish-doubt screen, but any post could send it
-- through the API. Only the server sets it now: the publishDoubt action inserts the post with the person's session
-- (RLS, block and rate limit as usual) and then marks it with the service role, after reading the person's own saved
-- doubt. Existing posts keep their mark.
revoke insert (ai_answer) on table public.forum_posts from authenticated;

comment on column public.forum_posts.ai_answer is
  'Published from a saved AI doubt (publishDoubt). Set only by the server (service role); the text may have been edited';
