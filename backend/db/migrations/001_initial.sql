-- ============================================================
-- SEO Auditor Module 1 — MySQL Database Schema
-- Migration: 001_initial.sql
-- Run: mysql -u root -p seo_auditor < 001_initial.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS seo_auditor
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE seo_auditor;

-- ── Main audits table ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audits (
  id                VARCHAR(36)   NOT NULL PRIMARY KEY,
  original_url      TEXT          NOT NULL,
  status            VARCHAR(32)   NOT NULL DEFAULT 'queued',
  total_score       FLOAT                  DEFAULT NULL,
  grade             VARCHAR(4)             DEFAULT NULL,
  snapshot_dir      TEXT                   DEFAULT NULL,
  snapshot_zip_path TEXT                   DEFAULT NULL,
  snapshot_asset_count INT                 DEFAULT 0,
  pdf_path          TEXT                   DEFAULT NULL,
  issue_count_critical  INT               DEFAULT 0,
  issue_count_warning   INT               DEFAULT 0,
  issue_count_info      INT               DEFAULT 0,
  degradations_applied  JSON               DEFAULT NULL,
  created_at        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at      DATETIME               DEFAULT NULL,
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ── Step-level tracking (for granular progress) ──────────────
CREATE TABLE IF NOT EXISTS audit_steps (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  audit_id      VARCHAR(36)   NOT NULL,
  step_name     VARCHAR(64)   NOT NULL,
  step_label    VARCHAR(128)            DEFAULT '',
  status        VARCHAR(16)   NOT NULL DEFAULT 'pending',
  started_at    DATETIME               DEFAULT NULL,
  completed_at  DATETIME               DEFAULT NULL,
  message       TEXT                   DEFAULT NULL,
  FOREIGN KEY (audit_id) REFERENCES audits(id) ON DELETE CASCADE,
  INDEX idx_audit_id (audit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ── Scoring standards reference table ───────────────────────
CREATE TABLE IF NOT EXISTS scoring_standards (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  category    VARCHAR(64)   NOT NULL,
  check_id    VARCHAR(64)   NOT NULL,
  description TEXT          NOT NULL,
  severity    VARCHAR(16)   NOT NULL,
  impact      INT           NOT NULL,
  weight      FLOAT         NOT NULL DEFAULT 0,
  reference   TEXT                   DEFAULT NULL,
  UNIQUE KEY uq_check (category, check_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ── Sample seed data ─────────────────────────────────────────
INSERT IGNORE INTO scoring_standards (category, check_id, description, severity, impact, weight, reference) VALUES
('Title Tag',       'title_missing',          'Title tag is absent',                         'critical', 10, 15.0, 'Google Search Quality Evaluator Guidelines §4.1'),
('Title Tag',       'title_too_short',         'Title is shorter than 10 characters',         'warning',  6,  15.0, 'Moz On-Page Ranking Factors 2021'),
('Title Tag',       'title_too_long',          'Title exceeds 60 characters (truncated in SERP)', 'warning', 5, 15.0, 'Moz On-Page Ranking Factors 2021'),
('Meta Description','meta_missing',            'Meta description is absent',                  'critical', 8,  10.0, 'Google developer docs — meta description'),
('Meta Description','meta_too_short',          'Meta description < 50 characters',            'warning',  5,  10.0, 'Backlinko SERP CTR Study 2023'),
('Meta Description','meta_too_long',           'Meta description > 160 characters (truncated)','warning', 4,  10.0, 'Backlinko SERP CTR Study 2023'),
('Headings',        'h1_missing',              'No H1 tag found',                             'critical', 9,  12.0, 'W3C HTML Spec §4.3.11'),
('Headings',        'h1_duplicate',            'Multiple H1 tags present',                    'warning',  6,  12.0, 'W3C HTML Spec §4.3.11'),
('Headings',        'heading_skip',            'Heading hierarchy level skipped',              'warning',  5,  12.0, 'WCAG 2.1 SC 1.3.1'),
('Content',         'thin_content',            'Word count < 300 (thin content)',             'critical', 9,  20.0, 'Google Helpful Content System'),
('Content',         'low_content',             'Word count 300–499',                          'warning',  5,  20.0, 'Backlinko 11.8M results study 2020'),
('Images',          'img_missing_alt',         'Images missing alt text',                     'warning',  7,   8.0, 'WCAG 2.1 SC 1.1.1'),
('Images',          'img_all_missing',         'All images lack alt text',                    'critical', 9,   8.0, 'WCAG 2.1 SC 1.1.1'),
('Links',           'no_internal_links',       'No internal links found',                     'warning',  6,   8.0, 'Moz Internal Linking Guide'),
('Technical',       'no_viewport',             'Missing viewport meta tag',                   'critical', 10, 17.0, 'Google Mobile-First Indexing guide'),
('Technical',       'no_lang',                 'Missing lang attribute on <html>',            'warning',  5,  17.0, 'W3C HTML lang attribute spec'),
('Technical',       'no_canonical',            'Missing canonical URL',                       'warning',  6,  17.0, 'Google Canonical URL documentation'),
('Technical',       'robots_noindex',          'robots meta = noindex (blocks indexing)',     'critical', 10, 17.0, 'Google robots meta tag documentation'),
('Technical',       'slow_page',               'Page load time > 3000ms',                    'warning',  7,  17.0, 'Google Core Web Vitals'),
('Schema',          'no_schema',               'No structured data (JSON-LD) found',         'info',     4,   5.0, 'Google Rich Results documentation'),
('Semantic Relevance','low_semantic_sim',      'Title–content semantic similarity < 0.3',    'warning',  6,   5.0, 'Google BERT / Helpful Content System');


-- ── Verify ──────────────────────────────────────────────────
SELECT 'Schema created successfully' AS status;
