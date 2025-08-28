import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html');
  await page.getByRole('textbox', { name: 'Email address or mobile number' }).click();
  await page.getByRole('textbox', { name: 'Email address or mobile number' }).fill('admin@quickfindai.com');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox', { name: 'Enter password' }).fill('#QuickFind');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'I Understand' }).click();
  await page.getByRole('heading', { name: 'Items' }).getByRole('button').click();
  await page.getByRole('link', { name: 'Items' }).click();
  await page.getByRole('button', { name: 'New' }).click();
  await page.getByRole('textbox', { name: 'Name' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('test item 88');
  await page.getByRole('combobox', { name: 'Unit*' }).click();
  await page.getByRole('option', { name: 'box Delete' }).locator('div').nth(1).click();
  await page.getByRole('textbox', { name: 'Selling Price*' }).click();
  await page.getByRole('textbox', { name: 'Selling Price*' }).fill('67');
  await page.getByRole('textbox', { name: 'Cost Price*' }).click();
  await page.getByRole('textbox', { name: 'Cost Price*' }).fill('59');
  await page.locator('#ac-ember442').getByText('Sales').click();
  await page.getByText('Late Fee Income').click();
  await page.getByText('Select an account').click();
  await page.getByText('Inventory Asset').click();
  await page.getByText('Select the valuation method').click();
  await page.getByText('WAC (Weighted Average Costing)').click();
  await page.getByRole('button', { name: 'Save' }).click();
});