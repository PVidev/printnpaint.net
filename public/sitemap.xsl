<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">

  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes" />

  <xsl:template match="/">
    <html lang="bg">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>XML Sitemap · Print &amp; Paint</title>
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #06080d;
            color: #f8fafc;
            padding: 32px 20px 60px;
            line-height: 1.5;
          }
          .wrap { max-width: 1080px; margin: 0 auto; }
          .head {
            background: rgba(15, 20, 32, 0.9);
            border: 1px solid rgba(0, 240, 255, 0.25);
            border-radius: 16px;
            padding: 24px 28px;
            margin-bottom: 24px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 16px;
          }
          .head h1 { font-size: 1.5rem; font-weight: 800; }
          .head h1 span { color: #00f0ff; }
          .head p { color: #94a3b8; font-size: 0.9rem; margin-top: 4px; }
          .badge {
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 0.8rem;
            padding: 6px 12px;
            border-radius: 999px;
            background: rgba(0, 240, 255, 0.12);
            color: #00f0ff;
            border: 1px solid rgba(0, 240, 255, 0.35);
          }
          .card {
            background: #0c111d;
            border: 1px solid rgba(255, 255, 255, 0.09);
            border-radius: 14px;
            overflow: hidden;
            margin-bottom: 24px;
          }
          .card-title {
            padding: 14px 20px;
            background: #121929;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            font-weight: 700;
            font-size: 0.95rem;
            color: #00f0ff;
          }
          table { width: 100%; border-collapse: collapse; }
          th, td {
            padding: 12px 16px;
            text-align: left;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            font-size: 0.88rem;
          }
          th {
            color: #94a3b8;
            font-size: 0.76rem;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            background: rgba(255, 255, 255, 0.02);
          }
          a { color: #00f0ff; text-decoration: none; word-break: break-all; }
          a:hover { text-decoration: underline; }
          .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82rem; color: #cbd5e1; }
          .img-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
            gap: 12px;
            padding: 16px;
          }
          .img-tile {
            display: block;
            background: #06080d;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 10px;
            overflow: hidden;
            transition: border-color 0.15s ease;
          }
          .img-tile:hover { border-color: #00f0ff; text-decoration: none; }
          .img-tile img {
            width: 100%;
            height: 130px;
            object-fit: cover;
            display: block;
          }
          .img-tile span {
            display: block;
            padding: 6px 8px;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 0.7rem;
            color: #94a3b8;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .back {
            display: inline-block;
            color: #94a3b8;
            font-size: 0.85rem;
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="head">
            <div>
              <h1><span>Print</span> &amp; Paint — XML Sitemap</h1>
              <p>Автоматично генерирана карта на сайта за търсачки (Google, Bing, AI Agents).</p>
            </div>
            <div class="badge">
              URLs: <xsl:value-of select="count(sitemap:urlset/sitemap:url)" />
              · Снимки: <xsl:value-of select="count(sitemap:urlset/sitemap:url/image:image)" />
            </div>
          </div>

          <div class="card">
            <div class="card-title">Индексирани страници</div>
            <table>
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Последна промяна</th>
                  <th>Честота</th>
                  <th>Приоритет</th>
                  <th>Снимки</th>
                </tr>
              </thead>
              <tbody>
                <xsl:for-each select="sitemap:urlset/sitemap:url">
                  <tr>
                    <td>
                      <a href="{sitemap:loc}">
                        <xsl:value-of select="sitemap:loc" />
                      </a>
                    </td>
                    <td class="mono"><xsl:value-of select="sitemap:lastmod" /></td>
                    <td class="mono"><xsl:value-of select="sitemap:changefreq" /></td>
                    <td class="mono"><xsl:value-of select="sitemap:priority" /></td>
                    <td class="mono"><xsl:value-of select="count(image:image)" /></td>
                  </tr>
                </xsl:for-each>
              </tbody>
            </table>
          </div>

          <xsl:if test="count(sitemap:urlset/sitemap:url/image:image) &gt; 0">
            <div class="card">
              <div class="card-title">
                Индексирани снимки от каталога (<xsl:value-of select="count(sitemap:urlset/sitemap:url/image:image)" />)
              </div>
              <div class="img-grid">
                <xsl:for-each select="sitemap:urlset/sitemap:url/image:image">
                  <a class="img-tile" href="{image:loc}" target="_blank" rel="noopener">
                    <img src="{image:loc}" loading="lazy" alt="Catalog image" />
                    <span><xsl:value-of select="image:loc" /></span>
                  </a>
                </xsl:for-each>
              </div>
            </div>
          </xsl:if>

          <a class="back" href="/">← Обратно към printnpaint.net</a>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
