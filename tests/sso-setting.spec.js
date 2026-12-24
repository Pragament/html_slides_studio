// The "sso" setting in the school's PIN record, on the real pages. The PIN service, SSO and school are mocked.
import {expect,test} from '@playwright/test';
import {mockSchool,MOCK_PIN} from './helpers/mockSchool.js';
const cases=[['on for every app',true,false],['on for Slide Studio',{slidestudio:true},false],['no setting',undefined,true],['off for every app',false,true],['on for another app',{htmlstudio:true},true]];
for(const [label,sso,off] of cases)test(`SSO setting: ${label}`,async({page,browser,context})=>{
  const school=mockSchool();school.flags.sso=sso;school.flags.classPin='123456';await school.install(page);
  const cloud=page.locator('.student-cloud-dialog'),field=name=>cloud.getByLabel(name,{exact:true}),openCloud=()=>page.locator('.cloud-entry').first().click();
  const signIn=async classPin=>{await field('School PIN').fill(MOCK_PIN);await field('Admission number').fill('STUDENT-A');await field('Registered phone number').fill('9990000001');await cloud.locator('#student-class-pin').fill(classPin);await cloud.getByRole('button',{name:/Sign in to my cloud/}).click();};
  await page.goto('/');await page.getByRole('button',{name:'New Presentation',exact:false}).click();await page.getByLabel('Presentation name').fill('Setting story');
  await openCloud();const beforePin=school.requestCount;
  await signIn('000000');await expect(cloud.getByRole('alert')).toContainText("Those details didn't work");
  await signIn('123456');await expect(cloud.getByText('Hello, Test A!')).toBeVisible();
  await expect(cloud.getByText(off?'Signed in to Slide Studio in this tab':'Shared sign-in across your connected apps')).toBeVisible();
  await cloud.getByRole('button',{name:'Save to cloud',exact:true}).click();await expect(page.locator('.cloud-notice')).toContainText('is saved in your cloud');
  await cloud.getByRole('button',{name:'Save to cloud',exact:true}).click();await expect.poll(()=>[...school.documents.values()][0].version).toBe(2);expect(school.documents.size).toBe(1);
  await cloud.getByRole('button',{name:'Copy share URL for Setting story'}).click();
  const link=await page.locator('#current-share-url').inputValue();expect(new URL(link).searchParams.get('pin')).toBe(MOCK_PIN);
  expect(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}))).not.toMatch(/9990000001|123456|STUDENT-A/);
  // Still signed in after a refresh, and assigned activities use the same session.
  await page.reload();await expect(page.getByRole('button',{name:'My cloud'}).first()).toBeVisible();
  await page.getByRole('button',{name:'Assigned activities'}).click();await expect(page.getByRole('dialog',{name:'Assigned activities'}).getByRole('status')).not.toHaveText('');
  const activities=await page.getByRole('dialog',{name:'Assigned activities'}).getByRole('status').textContent();
  if(off){expect(activities).toBe('No activities assigned.');expect(school.direct.at(-1).body).toMatchObject({app:'levelup',action:'activities',payload:{studio:'slide'}});}
  await page.getByRole('dialog',{name:'Assigned activities'}).getByRole('button',{name:'Close'}).click();
  // A second tab has its own sign-in only when the shared sign-in is off.
  const tab=await context.newPage();await school.install(tab);await tab.goto('/');await expect(tab.getByRole('button',{name:off?'Student sign in':'My cloud'}).first()).toBeVisible();await tab.close();
  expect(school.pinRequestCount).toBe(1);// once per device, for two sign-ins, a refresh and a second tab
  // Anyone can open the share link on another device, until sharing is stopped.
  const other=await browser.newContext(),viewer=await other.newPage();await school.install(viewer);await viewer.goto(link);await expect(viewer).toHaveTitle(/Setting story/);
  await openCloud();await cloud.getByRole('button',{name:'Stop sharing Setting story'}).click();await expect(cloud.getByText('Sharing is off')).toBeVisible();
  await viewer.reload();await expect(viewer.getByRole('alert')).toContainText('unavailable');await other.close();
  await cloud.getByRole('button',{name:'Sign out',exact:true}).click();await expect(cloud.getByText(off?'Signed out of Slide Studio.':'Signed out of your connected apps.')).toBeVisible();
  await page.reload();await expect(page.getByRole('button',{name:'Student sign in'}).first()).toBeVisible();
  if(off)expect(school.requestCount).toBe(beforePin);else expect(school.direct).toEqual([]);
});
