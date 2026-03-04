// @ts-nocheck
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import * as cheerio from 'cheerio';
import * as fs from 'fs';
import * as path from 'path';

const BASE_URL = 'https://dannemking.com';

const SEED_PAGES = [
  '/',
  '/skin-conditions/',
  '/products/',
  '/the-dmk-difference/',
  '/who-we-are/',
  '/contact-us/',
  '/clinic-locator/',
  '/skin-care-professional/dmk-certified/',
  '/dmk-rewards/',
  '/terms-and-conditions/',
  '/danne/',
  '/about/',
  '/dmk-cosmetics/',
];

const SKIP_PATTERNS = [
  /\.(pdf|jpg|jpeg|png|gif|svg|webp|mp4|mp3|zip|css|js)$/i,
  /\/wp-admin/,
  /\/wp-login/,
  /\/wp-content/,
  /\/feed\//,
  /\/cart\//,
  /\/checkout\//,
  /\/my-account\//,
  /#/,
  /\?/,
];

function shouldSkip(url: string): boolean {
  return SKIP_PATTERNS.some((p) => p.test(url));
}

function normalizeUrl(href: string): string | null {
  try {
    const url = new URL(href, BASE_URL);
    if (url.hostname !== 'dannemking.com' && url.hostname !== 'www.dannemking.com') {
      return null;
    }
    // Remove trailing hash and query
    let pathname = url.pathname;
    // Ensure trailing slash for consistency
    if (!pathname.endsWith('/') && !pathname.match(/\.\w+$/)) {
      pathname += '/';
    }
    return `${BASE_URL}${pathname}`;
  } catch {
    return null;
  }
}

async function fetchPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DMKBot/1.0; knowledge-base-builder)',
      },
    });
    if (!res.ok) {
      console.warn(`  [${res.status}] ${url}`);
      return null;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('text/xml') && !contentType.includes('application/xml')) {
      return null;
    }
    return await res.text();
  } catch (err) {
    console.warn(`  [ERROR] ${url}: ${err}`);
    return null;
  }
}

async function fetchSitemapUrls(): Promise<string[]> {
  console.log('Fetching sitemap...');
  const html = await fetchPage(`${BASE_URL}/sitemap.xml`);
  if (!html) return [];

  const urls: string[] = [];
  // Parse sitemap index or direct sitemap
  const $ = cheerio.load(html, { xmlMode: true });

  // Check for sitemap index
  const sitemapLocs = $('sitemap > loc');
  if (sitemapLocs.length > 0) {
    console.log(`  Found sitemap index with ${sitemapLocs.length} sub-sitemaps`);
    for (const el of sitemapLocs.toArray()) {
      const subUrl = $(el).text().trim();
      if (!subUrl) continue;
      const subHtml = await fetchPage(subUrl);
      if (!subHtml) continue;
      const sub$ = cheerio.load(subHtml, { xmlMode: true });
      sub$('url > loc').each((_, locEl) => {
        const loc = sub$(locEl).text().trim();
        if (loc) urls.push(loc);
      });
    }
  }

  // Also check for direct URL entries
  $('url > loc').each((_, el) => {
    const loc = $(el).text().trim();
    if (loc) urls.push(loc);
  });

  console.log(`  Found ${urls.length} URLs from sitemap`);
  return urls;
}

function extractLinks($: any): string[] {
  const links: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (href) {
      const normalized = normalizeUrl(href);
      if (normalized) links.push(normalized);
    }
  });
  return links;
}

function extractProductLinks($: any): string[] {
  const links: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (href) {
      const normalized = normalizeUrl(href);
      if (normalized && /\/product\//.test(normalized)) {
        links.push(normalized);
      }
    }
  });
  return links;
}

function htmlToMarkdown($: any): string {
  // Remove non-content elements
  $('script, style, noscript, iframe, svg, nav, header, footer').remove();
  $('[role="navigation"], [role="banner"], [role="contentinfo"]').remove();
  $('.header, .footer, .nav, .navbar, .sidebar, .menu, .widget').remove();
  $('#header, #footer, #nav, #navbar, #sidebar, #menu').remove();
  $('.woocommerce-breadcrumb, .breadcrumb, .breadcrumbs').remove();
  $('.wp-block-navigation, .wp-block-site-title').remove();
  $('.comment, .comments, #comments, .respond').remove();
  $('form').remove();

  // Try to find main content area
  let content = $('main, [role="main"], #main-content, .main-content, .entry-content, .page-content, article, .site-content');
  if (content.length === 0) {
    content = $('body');
  }

  const lines: string[] = [];

  function processNode(el: any) {
    if (el.type === 'text') {
      const text = el.data?.trim();
      if (text) lines.push(text);
      return;
    }

    if (el.type !== 'tag') return;
    const tagEl = el;
    const tag = tagEl.tagName?.toLowerCase() || tagEl.name?.toLowerCase();
    if (!tag) return;

    // Skip hidden elements
    const style = $(tagEl).attr('style') || '';
    if (style.includes('display:none') || style.includes('display: none')) return;

    switch (tag) {
      case 'h1':
        lines.push(`\n# ${$(tagEl).text().trim()}\n`);
        break;
      case 'h2':
        lines.push(`\n## ${$(tagEl).text().trim()}\n`);
        break;
      case 'h3':
        lines.push(`\n### ${$(tagEl).text().trim()}\n`);
        break;
      case 'h4':
        lines.push(`\n#### ${$(tagEl).text().trim()}\n`);
        break;
      case 'h5':
      case 'h6':
        lines.push(`\n##### ${$(tagEl).text().trim()}\n`);
        break;
      case 'p':
        const pText = $(tagEl).text().trim();
        if (pText) lines.push(`\n${pText}\n`);
        break;
      case 'li': {
        const liText = $(tagEl).text().trim();
        if (liText) lines.push(`- ${liText}`);
        break;
      }
      case 'br':
        lines.push('\n');
        break;
      case 'a': {
        const href = $(tagEl).attr('href') || '';
        const text = $(tagEl).text().trim();
        if (text && href && !href.startsWith('#') && !href.startsWith('javascript:')) {
          lines.push(`[${text}](${href})`);
        } else if (text) {
          lines.push(text);
        }
        break;
      }
      case 'img': {
        const alt = $(tagEl).attr('alt')?.trim();
        if (alt) lines.push(`*${alt}*`);
        break;
      }
      case 'strong':
      case 'b': {
        const text = $(tagEl).text().trim();
        if (text) lines.push(`**${text}**`);
        break;
      }
      case 'em':
      case 'i': {
        const text = $(tagEl).text().trim();
        if (text) lines.push(`*${text}*`);
        break;
      }
      case 'blockquote': {
        const text = $(tagEl).text().trim();
        if (text) lines.push(`\n> ${text}\n`);
        break;
      }
      case 'ul':
      case 'ol':
      case 'div':
      case 'section':
      case 'article':
      case 'main':
      case 'span':
      case 'table':
      case 'tbody':
      case 'thead':
      case 'tr':
      case 'td':
      case 'th':
      case 'figure':
      case 'figcaption':
        // Recurse into container elements
        $(tagEl).contents().each((_, child) => processNode(child));
        break;
      default:
        // For other elements, just recurse
        $(tagEl).contents().each((_, child) => processNode(child));
        break;
    }
  }

  content.each((_, el) => {
    $(el).contents().each((_, child) => processNode(child));
  });

  // Clean up the output
  let result = lines.join('\n');
  // Remove excessive blank lines
  result = result.replace(/\n{4,}/g, '\n\n\n');
  // Remove leading/trailing whitespace per line
  result = result
    .split('\n')
    .map((l) => l.trim())
    .join('\n');
  // Remove leading/trailing blank lines
  result = result.trim();

  return result;
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const visited = new Set<string>();
  const toVisit = new Set<string>();
  const results: { url: string; content: string }[] = [];

  // Add seed pages
  for (const p of SEED_PAGES) {
    toVisit.add(`${BASE_URL}${p}`);
  }

  // Fetch sitemap URLs
  const sitemapUrls = await fetchSitemapUrls();
  for (const url of sitemapUrls) {
    const normalized = normalizeUrl(url);
    if (normalized && !shouldSkip(normalized)) {
      toVisit.add(normalized);
    }
  }

  console.log(`\nStarting scrape with ${toVisit.size} URLs...\n`);

  // Process all URLs
  while (toVisit.size > 0) {
    const url = toVisit.values().next().value!;
    toVisit.delete(url);

    if (visited.has(url)) continue;
    visited.add(url);

    if (shouldSkip(url)) continue;

    console.log(`Scraping: ${url}`);
    const html = await fetchPage(url);
    if (!html) continue;

    const $ = cheerio.load(html);

    // Extract product links from any page (but especially /products/)
    const productLinks = extractProductLinks($);
    for (const link of productLinks) {
      if (!visited.has(link) && !shouldSkip(link)) {
        toVisit.add(link);
      }
    }

    // Also discover other internal links from seed pages
    if (SEED_PAGES.some((p) => url === `${BASE_URL}${p}`)) {
      const allLinks = extractLinks($);
      for (const link of allLinks) {
        if (!visited.has(link) && !shouldSkip(link)) {
          toVisit.add(link);
        }
      }
    }

    // Extract content
    const markdown = htmlToMarkdown($);
    if (markdown && markdown.length > 50) {
      results.push({ url, content: markdown });
      console.log(`  -> ${markdown.length} chars extracted`);
    } else {
      console.log(`  -> (skipped, too little content)`);
    }

    // Be polite
    await sleep(500);
  }

  // Sort results: seed pages first, then alphabetically
  results.sort((a, b) => {
    const aIsSeed = SEED_PAGES.some((p) => a.url === `${BASE_URL}${p}`);
    const bIsSeed = SEED_PAGES.some((p) => b.url === `${BASE_URL}${p}`);
    if (aIsSeed && !bIsSeed) return -1;
    if (!aIsSeed && bIsSeed) return 1;
    return a.url.localeCompare(b.url);
  });

  // Build output
  const outputParts: string[] = [];
  outputParts.push('# DMK (Danne Montague-King) Website Content\n');
  outputParts.push(`Scraped on: ${new Date().toISOString().split('T')[0]}\n`);
  outputParts.push(`Total pages: ${results.length}\n`);

  for (const { url, content } of results) {
    outputParts.push('\n---\n');
    outputParts.push(`\n## ${url}\n`);
    outputParts.push(content);
    outputParts.push('\n');
  }

  // Write output
  const outputDir = path.join(process.cwd(), 'docs');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = path.join(outputDir, 'scraped-content.md');
  fs.writeFileSync(outputPath, outputParts.join('\n'), 'utf-8');

  console.log(`\nDone! Scraped ${results.length} pages.`);
  console.log(`Output: ${outputPath}`);
}

main().catch((err) => {
  console.error('Scrape failed:', err);
  process.exit(1);
});
