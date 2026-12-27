-- A question typed in by hand and accepted into the shared bank by an admin (decision 0016). Its own file: a new
-- enum value cannot be used in the transaction that adds it (20261229100200 uses it).
alter type public.question_origin add value if not exists 'community';
