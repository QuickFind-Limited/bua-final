import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://accounts.zoho.com/signin?servicename=ZohoInventory');
  await page.getByRole('textbox', { name: 'Email address or mobile number' }).click();
});