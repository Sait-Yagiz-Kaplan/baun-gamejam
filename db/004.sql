alter table reviews add column if not exists note text not null default '';
alter table files add column if not exists size_bytes int;
update files set size_bytes = octet_length(data) where size_bytes is null and data is not null;
