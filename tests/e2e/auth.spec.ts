import { test, expect } from "@playwright/test";

test.describe("Authentication", () => {
  test("should login as admin and redirect to admin dashboard", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[name="email"]', "admin@taskmaster.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/admin");
    await expect(page.locator("h1")).toContainText("Admin Dashboard");
  });

  test("should login as operator and redirect to operator dashboard", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[name="email"]', "operator1@taskmaster.com");
    await page.fill('input[name="password"]', "password123");
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/operator");
    await expect(page.locator("h1")).toContainText("Operator Dashboard");
  });

  test("should show error for invalid credentials", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[name="email"]', "invalid@taskmaster.com");
    await page.fill('input[name="password"]', "wrongpassword");
    await page.click('button[type="submit"]');

    await expect(page.locator("text=Invalid email or password")).toBeVisible();
  });
});
