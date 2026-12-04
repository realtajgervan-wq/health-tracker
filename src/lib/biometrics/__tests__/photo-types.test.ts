import { describe, expect, it } from "vitest";
import {
  extForMime,
  MAX_PHOTO_BYTES,
  photoStoragePath,
  validatePhotoUpload,
} from "../photo-types";

describe("extForMime", () => {
  it("maps accepted image types to extensions", () => {
    expect(extForMime("image/jpeg")).toBe("jpg");
    expect(extForMime("image/png")).toBe("png");
    expect(extForMime("image/webp")).toBe("webp");
    // iPhones shoot HEIC by default — must be accepted even if not renderable.
    expect(extForMime("image/heic")).toBe("heic");
    expect(extForMime("image/heif")).toBe("heif");
  });

  it("rejects non-image / unknown types", () => {
    expect(extForMime("application/pdf")).toBeNull();
    expect(extForMime("")).toBeNull();
  });
});

describe("photoStoragePath", () => {
  it("keys the object by user and row id (one object per row)", () => {
    expect(photoStoragePath("user-a", "abc123", "jpg")).toBe("user-a/abc123.jpg");
  });
});

describe("validatePhotoUpload", () => {
  it("accepts a normal phone photo and returns its extension", () => {
    expect(validatePhotoUpload("image/heic", 4 * 1024 * 1024)).toEqual({
      ext: "heic",
    });
  });

  it("rejects unsupported types", () => {
    const r = validatePhotoUpload("text/plain", 1000);
    expect(r).toHaveProperty("error");
  });

  it("rejects empty and oversized files", () => {
    expect(validatePhotoUpload("image/jpeg", 0)).toHaveProperty("error");
    expect(validatePhotoUpload("image/jpeg", MAX_PHOTO_BYTES + 1)).toHaveProperty(
      "error",
    );
  });

  it("accepts a file exactly at the size ceiling", () => {
    expect(validatePhotoUpload("image/jpeg", MAX_PHOTO_BYTES)).toEqual({
      ext: "jpg",
    });
  });
});
