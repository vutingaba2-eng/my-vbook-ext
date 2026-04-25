// ============================================================
// VBook Extension - MeTruyenCV (metruyencv.com)
// Tác giả: vibe-coded cùng Claude 😄
// Tính năng:
//   - Tìm kiếm truyện
//   - Lấy thông tin chi tiết truyện (tên, tác giả, ảnh bìa, mô tả, thể loại)
//   - Lấy danh sách chương
//   - Lấy nội dung từng chương (dùng session đăng nhập sẵn)
// ============================================================

const BASE_URL = "https://metruyencv.com";

// ──────────────────────────────────────────────
// HÀM TÌM KIẾM TRUYỆN
// Input: keyword (string)
// Output: danh sách truyện [{title, url, cover, author}]
// ──────────────────────────────────────────────
function search(keyword) {
  var url = BASE_URL + "/tim-kiem?keywords=" + encodeURIComponent(keyword);
  var res = fetch(url);
  if (!res.ok) return [];

  var doc = res.html();
  var items = doc.select("div.grid > div.border");
  var results = [];

  for (var i = 0; i < items.size(); i++) {
    var item = items.get(i);
    try {
      var linkEl = item.selectFirst("a[href]");
      var imgEl = item.selectFirst("img");
      var titleEl = item.selectFirst("h3, .font-semibold, a span");
      var authorEl = item.selectFirst(".text-gray-500, .author, small");

      var href = linkEl ? linkEl.attr("href") : null;
      if (!href) continue;

      var novelUrl = href.startsWith("http") ? href : BASE_URL + href;
      var title = titleEl ? titleEl.text().trim() : (linkEl ? linkEl.text().trim() : "");
      var cover = imgEl ? imgEl.attr("src") : "";
      var author = authorEl ? authorEl.text().trim() : "";

      if (title) {
        results.push({
          title: title,
          url: novelUrl,
          cover: cover,
          author: author
        });
      }
    } catch (e) {}
  }

  return results;
}

// ──────────────────────────────────────────────
// HÀM LẤY THÔNG TIN CHI TIẾT TRUYỆN
// Input: url truyện (vd: https://metruyencv.com/truyen/ten-truyen)
// Output: object thông tin truyện
// ──────────────────────────────────────────────
function getDetail(url) {
  var res = fetch(url);
  if (!res.ok) return null;

  var doc = res.html();
  var novel = {};

  // Tiêu đề
  var titleEl = doc.selectFirst("h1, .truyen-title, h1.font-bold");
  novel.title = titleEl ? titleEl.text().trim() : "";

  // Tác giả
  var authorEl = doc.selectFirst("a[href*='tac-gia'], .author a, [itemprop='author']");
  novel.author = authorEl ? authorEl.text().trim() : "";

  // Ảnh bìa
  var coverEl = doc.selectFirst("img.w-44, img.shadow-lg, .book-cover img, img[alt]");
  novel.cover = coverEl ? coverEl.attr("src") : "";

  // Mô tả
  var descEl = doc.selectFirst(".truyen-intro, .book-intro, [itemprop='description'], .content-wrap p");
  novel.description = descEl ? descEl.text().trim() : "";

  // Thể loại
  var genreEls = doc.select("a[href*='the-loai'], .genre-item a, .categories a");
  var genres = [];
  for (var i = 0; i < genreEls.size(); i++) {
    genres.push(genreEls.get(i).text().trim());
  }
  novel.genres = genres.join(", ");

  // Trạng thái
  var statusEl = doc.selectFirst(".text-green-500, .text-rose-700, .text-red-400, .status");
  novel.status = statusEl ? statusEl.text().trim() : "";

  // URL gốc
  novel.url = url;

  return novel;
}

// ──────────────────────────────────────────────
// HÀM LẤY DANH SÁCH CHƯƠNG
// Input: url truyện
// Output: mảng [{title, url}] - sắp xếp từ chương 1 trở đi
// ──────────────────────────────────────────────
function getChapters(url) {
  // Lấy slug truyện từ URL
  var slug = url.replace(BASE_URL + "/truyen/", "").replace(/\/$/, "");
  var chapters = [];
  var page = 1;

  while (true) {
    // metruyencv dùng API phân trang để load chương
    var apiUrl = BASE_URL + "/truyen/" + slug + "?page=" + page;
    var res = fetch(apiUrl);
    if (!res.ok) break;

    var doc = res.html();

    // Chọn tất cả link chương
    var chapterEls = doc.select("a[href*='/chuong-']");
    if (chapterEls.size() === 0) break;

    var countBefore = chapters.length;

    for (var i = 0; i < chapterEls.size(); i++) {
      var el = chapterEls.get(i);
      var href = el.attr("href");
      var chapterUrl = href.startsWith("http") ? href : BASE_URL + href;
      var chapterTitle = el.text().trim();

      // Tránh trùng lặp
      var isDuplicate = false;
      for (var j = 0; j < chapters.length; j++) {
        if (chapters[j].url === chapterUrl) { isDuplicate = true; break; }
      }
      if (!isDuplicate && chapterTitle) {
        chapters.push({ title: chapterTitle, url: chapterUrl });
      }
    }

    // Nếu không có chương mới → đã hết trang
    if (chapters.length === countBefore) break;

    // Kiểm tra có trang tiếp không
    var nextPage = doc.selectFirst("a[href*='page=" + (page + 1) + "'], .pagination a:last-child");
    if (!nextPage) break;
    page++;
  }

  return chapters;
}

// ──────────────────────────────────────────────
// HÀM LẤY NỘI DUNG CHƯƠNG
// Input: url chương
// Output: string nội dung chương (text thuần)
// Lưu ý: dùng session đăng nhập sẵn của user
// ──────────────────────────────────────────────
function getContent(url) {
  var res = fetch(url);
  if (!res.ok) return "Không thể tải nội dung. Vui lòng kiểm tra kết nối hoặc đăng nhập lại.";

  var doc = res.html();

  // Thử nhiều selector vì metruyencv có thể thay đổi cấu trúc
  var contentEl = doc.selectFirst(
    "#chapter-c, " +
    ".chapter-c, " +
    "[id^='chapter-'], " +
    ".content-chapter, " +
    "div.content, " +
    "article .content"
  );

  if (!contentEl) {
    // Fallback: lấy thẻ div lớn nhất chứa nhiều text nhất
    var allDivs = doc.select("div");
    var maxLen = 0;
    for (var i = 0; i < allDivs.size(); i++) {
      var text = allDivs.get(i).ownText();
      if (text.length > maxLen) {
        maxLen = text.length;
        contentEl = allDivs.get(i);
      }
    }
  }

  if (!contentEl) return "Không tìm thấy nội dung chương. Trang có thể đã thay đổi cấu trúc.";

  // Lấy toàn bộ text, giữ xuống dòng
  var paragraphs = contentEl.select("p");
  if (paragraphs.size() > 0) {
    var lines = [];
    for (var i = 0; i < paragraphs.size(); i++) {
      var line = paragraphs.get(i).text().trim();
      if (line) lines.push(line);
    }
    return lines.join("\n\n");
  }

  // Nếu không có thẻ p, lấy text thô
  return contentEl.text().trim();
}
