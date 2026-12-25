// Four invented examples. Each has an AI-style text with mistakes planted in it, and the source it should have followed.
export const SAMPLES = [
  { id: 'notes', label: 'Meeting notes', name: 'meeting-notes.txt', source: `Project Tern, weekly call, Tuesday 14 April

Present: Amara Osei, Luis Ortega, Priya Raman.

The beta opens on 4 May for 250 customers.
Luis will send the price list to Fennimore by Friday 17 April.
The budget for the launch film is £18,500. Anything above that needs Amara's approval.
Support hours stay 9 am to 6 pm on weekdays. We will not offer weekend support during the beta.
Priya reported that 3 in 4 test users finished setup in under 10 minutes.
The contract with Fennimore runs for 12 months. Either side may end it with 60 days' notice.

Next call: Tuesday 21 April at 10 am.`,
    ai: `Hi all,

The beta opens on 4 May for 250 customers. Luis will send the price list to Fennimore by Friday 17 April. The budget for the launch film is £15,800, and anything above that needs Amara's approval.

We will offer weekend support during the beta. In testing, 3 in 4 users finished setup in under 10 minutes.

The Fennimore contract runs for a year, and either side may end it with 30 days' notice. Fennimore has also agreed to a joint press release in June.

Our next call is on Tuesday 21 April at 10 am.` },
  { id: 'letter', label: 'Cover letter', name: 'my-cv.txt', source: `Maya Lindqvist
Bristol, maya@example.com

Experience
Marketing assistant, Tideway Books, June 2023 to now
Runs the weekly newsletter, which has 9,400 readers. Raised the open rate from 21% to 34% in one year.
Planned four author events with 60 to 120 guests each.
Works with one designer and two freelance writers.

Barista, Corner Coffee, 2021 to 2023
Trained six new staff and handled stock.

Education
BA English Literature, University of Exeter, 2021

Skills
Mailchimp, Canva, basic Google Analytics
Swedish (native), Spanish (beginner)`,
    ai: `Dear hiring team,

I would love to join your marketing department. At Tideway Books I run the weekly newsletter, which has 9,400 readers. I raised its open rate from 21% to 43% in one year. I also planned four author events with up to 120 guests each, and I lead a team of five designers.

Before that I trained six new staff at Corner Coffee and handled stock. I have a degree in English Literature from the University of Exeter. I speak Swedish and fluent Spanish, and I am an expert in Google Analytics.

In 2024 I won an award for Young Marketer of the Year.

Kind regards,
Maya Lindqvist` },
  { id: 'lease', label: 'Tenancy agreement', name: 'tenancy-agreement.txt', file: 'samples/tenancy-agreement.txt',
    ai: `Here is a summary of your tenancy agreement:

The tenancy starts on 1 March and runs for twelve months. Rent is £1,140 a month, due on the first day of each month by standing order. The rent will not go up during the first year.

You pay a deposit of £1,315 before moving in. At the end of the tenancy it is returned within 30 days of both sides agreeing any deductions. Fair wear and tear can be deducted.

Heating and hot water are included in the rent, but you pay for electricity, water, broadband and council tax.

The landlord must give at least 24 hours' written notice before a visit. The landlord will repaint the flat every two years.

After six months either side may end the agreement early with one month's written notice. A lost key costs £18 to replace.` },
  { id: 'sales', label: 'Sales report', name: 'q3-sales.csv', source: `Northwind Bikes, third quarter 2025

Region, Revenue, Change on last quarter
North, £412,000, up 8%
South, £365,500, down 3%
Online, £598,200, up 21%
Total, £1,375,700, up 9%

Returns fell from 4.1% to 2.8% of orders.
The new Leeds shop opened on 8 September and is not yet included in the figures.
Stock of the Harrier model ran out in August. New stock is expected on 20 October.
The average order was £1,150, compared with £1,090 in the second quarter.`,
    ai: `Total revenue for the third quarter of 2025 was £1,375,700, up 9% on last quarter. Online sales did best, with £598,200, up 12%. The South was down 3% to £365,500. Together, online and the South made £973,700.

Returns rose from 4.1% to 2.8% of orders. The average order was £1,150, compared with £1,090 in the second quarter.

The new Leeds shop opened on 8 September and is included in the figures. New stock of the Harrier is expected on 20 November. Customer satisfaction reached a record high.` },
];

/** One line per kind of mistake, for the list on the page. The page runs the real checker on each. */
export const KINDS = [
  { label: 'Amounts', source: 'The budget for the launch film is £18,500.', ai: 'The launch film has a budget of £15,800.' },
  { label: 'Dates', source: 'New stock is expected on 20 October.', ai: 'New stock is expected on 20 November.' },
  { label: 'Names', source: 'Send the signed form to Priya Raman.', ai: 'Send the signed form to Priya Rahman.' },
  { label: 'Who does what', source: 'Present: Owen, Priya, Marcus. Marcus will send the quote on Friday.', ai: 'Priya will send the quote on Friday.' },
  { label: 'Sums', source: 'Online made £598,200. The South made £365,500.', ai: 'Online and the South made £973,700 together.' },
  { label: 'A lost “not”', source: 'Smoking is not allowed on the balcony.', ai: 'Smoking is allowed on the balcony.' },
  { label: 'May or must', source: 'Staff may work from home on Fridays.', ai: 'Staff must work from home on Fridays.' },
  { label: 'Pure invention', source: 'Fennimore signed the contract for twelve months.', ai: 'Fennimore also agreed to a joint press release.' },
];
