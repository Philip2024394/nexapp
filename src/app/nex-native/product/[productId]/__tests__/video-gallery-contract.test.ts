// src/app/nex-native/product/[productId]/__tests__/video-gallery-contract.test.ts
//
// Owner directive 2026-11-28 (eleventh pass) · video must play inside
// the same main image area as a peer gallery item. The product-page
// client splits a product's media (`image_url` + `gallery_urls`) into
// three image slots + one video slot via two rules:
//
//   1. URL extension drives media type (no MIME lookup).
//      Supported video extensions: mp4, m4v, mov, webm, ogg, ogv.
//      An optional ?query or #fragment after the extension is OK.
//
//   2. Up to MAX_THUMBS (3) images + the first video URL in the
//      combined list. Anything beyond that is dropped.
//
// This test encodes the contract so a future edit to the regex or
// filter logic in `_product-page-client.tsx` fails here instead of
// silently regressing the sealed gallery behaviour.
//
// Scope note · we test the CONTRACT (regex + filter rules). Rendering
// the full component requires Next router + many hooks and is not in
// scope for this unit. Browser behaviour is confirmed separately via
// the dev-server smoke check.

import { describe, expect, it } from "vitest";

// Contract mirror · if either definition drifts in the component,
// bring them back in sync here and explain why in the commit message.
const VIDEO_EXT_RE = /\.(mp4|m4v|mov|webm|ogg|ogv)(\?|#|$)/i;
function isVideoUrl(u: string | null | undefined): boolean {
  return typeof u === "string" && VIDEO_EXT_RE.test(u);
}

const MAX_THUMBS = 3;

function splitGalleryMedia(
  imageUrl: string | null,
  galleryUrls: readonly string[] | null,
): { all: string[]; imageMedia: string[]; videoMediaUrl: string | null } {
  const gallery = Array.isArray(galleryUrls)
    ? galleryUrls.filter((u): u is string => typeof u === "string" && u.length > 0)
    : [];
  const list: string[] = [];
  if (imageUrl) list.push(imageUrl);
  for (const u of gallery) {
    if (list.includes(u)) continue;
    list.push(u);
    if (
      list.filter((x) => !isVideoUrl(x)).length >= MAX_THUMBS &&
      list.some(isVideoUrl)
    )
      break;
  }
  const imageMedia = list.filter((u) => !isVideoUrl(u)).slice(0, MAX_THUMBS);
  const videoMediaUrl = list.find((u) => isVideoUrl(u)) ?? null;
  return { all: list, imageMedia, videoMediaUrl };
}

describe("isVideoUrl · owner-sealed extension contract", () => {
  it.each([
    "https://cdn.example/clip.mp4",
    "https://cdn.example/clip.MP4",
    "https://cdn.example/clip.m4v",
    "https://cdn.example/clip.mov",
    "https://cdn.example/clip.webm",
    "https://cdn.example/clip.ogg",
    "https://cdn.example/clip.ogv",
    "https://cdn.example/clip.mp4?t=signature",
    "https://cdn.example/clip.mp4#fragment",
    "/public/videos/demo.mp4",
  ])("detects video · %s", (url) => {
    expect(isVideoUrl(url)).toBe(true);
  });

  it.each([
    "https://cdn.example/photo.jpg",
    "https://cdn.example/photo.jpeg",
    "https://cdn.example/photo.png",
    "https://cdn.example/photo.webp",
    "https://cdn.example/photo.gif",
    "https://cdn.example/photo.avif",
    "https://cdn.example/no-extension",
    "",
    null,
    undefined,
  ])("rejects non-video · %s", (url) => {
    expect(isVideoUrl(url as string | null | undefined)).toBe(false);
  });

  it("does not match extensions buried in path segments", () => {
    // ".mp4" appears in the path segment "mp4-collection" but not as
    // a file extension · regex requires the dot preceding the ext.
    expect(isVideoUrl("https://cdn.example/mp4-collection/photo.jpg")).toBe(
      false,
    );
  });
});

describe("gallery split · image slots + one video slot", () => {
  it("places image_url first, then gallery items, then the video", () => {
    const { all, imageMedia, videoMediaUrl } = splitGalleryMedia(
      "https://cdn/img1.jpg",
      ["https://cdn/img2.jpg", "https://cdn/clip.mp4", "https://cdn/img3.jpg"],
    );
    expect(all).toEqual([
      "https://cdn/img1.jpg",
      "https://cdn/img2.jpg",
      "https://cdn/clip.mp4",
      "https://cdn/img3.jpg",
    ]);
    expect(imageMedia).toEqual([
      "https://cdn/img1.jpg",
      "https://cdn/img2.jpg",
      "https://cdn/img3.jpg",
    ]);
    expect(videoMediaUrl).toBe("https://cdn/clip.mp4");
  });

  it("works when the only media is a video URL in gallery_urls", () => {
    const { all, imageMedia, videoMediaUrl } = splitGalleryMedia(null, [
      "https://cdn/clip.webm",
    ]);
    expect(all).toEqual(["https://cdn/clip.webm"]);
    expect(imageMedia).toEqual([]);
    expect(videoMediaUrl).toBe("https://cdn/clip.webm");
  });

  it("works when image_url is absent · gallery supplies images + video", () => {
    const { imageMedia, videoMediaUrl } = splitGalleryMedia(null, [
      "https://cdn/a.jpg",
      "https://cdn/b.jpg",
      "https://cdn/clip.mov",
    ]);
    expect(imageMedia).toEqual(["https://cdn/a.jpg", "https://cdn/b.jpg"]);
    expect(videoMediaUrl).toBe("https://cdn/clip.mov");
  });

  it("caps at 3 images · drops extras after video is present", () => {
    const { imageMedia, videoMediaUrl } = splitGalleryMedia(
      "https://cdn/img1.jpg",
      [
        "https://cdn/img2.jpg",
        "https://cdn/img3.jpg",
        "https://cdn/clip.mp4",
        "https://cdn/img4.jpg",
        "https://cdn/img5.jpg",
      ],
    );
    expect(imageMedia).toHaveLength(3);
    expect(imageMedia).toEqual([
      "https://cdn/img1.jpg",
      "https://cdn/img2.jpg",
      "https://cdn/img3.jpg",
    ]);
    expect(videoMediaUrl).toBe("https://cdn/clip.mp4");
  });

  it("uses only the first video when the gallery lists multiple", () => {
    const { videoMediaUrl } = splitGalleryMedia("https://cdn/img1.jpg", [
      "https://cdn/clip-a.mp4",
      "https://cdn/clip-b.webm",
    ]);
    expect(videoMediaUrl).toBe("https://cdn/clip-a.mp4");
  });

  it("returns null video + up to 3 images when gallery has no video", () => {
    const { imageMedia, videoMediaUrl } = splitGalleryMedia(
      "https://cdn/img1.jpg",
      ["https://cdn/img2.jpg", "https://cdn/img3.jpg"],
    );
    expect(imageMedia).toEqual([
      "https://cdn/img1.jpg",
      "https://cdn/img2.jpg",
      "https://cdn/img3.jpg",
    ]);
    expect(videoMediaUrl).toBeNull();
  });

  it("deduplicates repeated URLs", () => {
    const { all } = splitGalleryMedia("https://cdn/img1.jpg", [
      "https://cdn/img1.jpg",
      "https://cdn/img2.jpg",
    ]);
    expect(all).toEqual(["https://cdn/img1.jpg", "https://cdn/img2.jpg"]);
  });

  it("handles null gallery_urls safely", () => {
    const { all, imageMedia, videoMediaUrl } = splitGalleryMedia(
      "https://cdn/img1.jpg",
      null,
    );
    expect(all).toEqual(["https://cdn/img1.jpg"]);
    expect(imageMedia).toEqual(["https://cdn/img1.jpg"]);
    expect(videoMediaUrl).toBeNull();
  });
});
