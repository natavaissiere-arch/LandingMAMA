# Звідки взято значення в legal.config.json

Дати повідомлень і скриншотів замовниці в завданні не вказані, тому тут їх немає. «Промпт 6, р. 1» означає блок
«Дані» із завдання від 29.12.2026, де для значень названо джерело «повідомлення та скриншоти замовниці»; самих
повідомлень і скриншотів я не бачив.

| Поле | Значення | Джерело |
|---|---|---|
| seller.fullName, status, rnokpp | ПІБ, ФОП, РНОКПП | Промпт 6, р. 1 |
| seller.taxSystem, taxSystemFrom, taxRegistrationDate, taxOffice | єдиний податок, 3 група, 5%; 04.10.2023; 05.10.2023; ГУ ДПС у Житомирській області | Промпт 6, р. 1 |
| seller.publicName | Наталія Вессьєр | Промпт 6, р. 1; те саме в `site.config.json` |
| seller.showRnokpp | true | Промпт 6, р. 1 (типове значення, не рішення замовниці) |
| seller.publicNameConfirmed | false | поле додане мною: ім'я ще не підтверджене |
| seller.vatPayer | false | висновок зі скриншота «Податки ФОП», наданого в чаті 29.12.2026: спрощена система, 3 група, ставка 5% (ставка без окремої сплати ПДВ) |
| seller.address | м. Житомир, м-н Короленка, 4, кв. 34 | слова замовниці, передані в чаті 29.12.2026 |
| seller.iban, bank | null | даних немає |
| contacts.email, hours, responseTerm | пошта, години, строк відповіді | Промпт 6, р. 1 |
| telegram (у `site.config.json`) | @nataliiamykhailova, єдиний для всього сайту | вказівка замовника в чаті 29.12.2026 |
| contacts.hoursDays | з понеділка по п'ятницю | слова замовниці, передані в чаті 29.12.2026 |
| contacts.phone | null | даних немає |
| product.name, contents, format, delivery, deliveryTiming, ifNoAccess | склад і порядок надання | Промпт 6, р. 1 |
| product.price, currency, priceValidUntil, isSingleProduct | 999 грн, UAH, 15.01.2027 23:59:59 Київ | Промпт 6, р. 1; збіг із `site.config.json` перевіряє збірка |
| product.accessTerm | безстроково | слова замовниці, передані в чаті 29.12.2026 |
| refund.policy, digitalContentConsentRequired | повернення не передбачено; потрібна згода | Промпт 6, р. 1 |
| payments.provider | WayForPay | Промпт 6, р. 1 |
| payments.payUrl | https://secure.wayforpay.com/button/be7a8cfb91c5a | надано в чаті 29.12.2026; на сторінці оплати: «Новорічний набір», 999 грн, ФОП Михайлова Наталія Олексіївна |
| payments.dataReceivedFromPayment | дата платежу, метод оплати, комісія, номер замовлення, сума авторизації, банк, опис платежу, телефон, email | скриншот кабінету WayForPay (зі слів у чаті 29.12.2026; сам скриншот я не бачив) |
| analytics.tool | null (аналітики немає) | вказівка замовника в чаті 29.12.2026 |
| privacy.retention, site.adultsOnly | null | даних немає (поля для пунктів із р. 2.3) |
| site.language, gdprSection, version | uk, false, 1.0 | Промпт 6, р. 1 |
| site.domain | newyearset.netlify.app | слова замовниці, передані в чаті 29.12.2026 |
| site.effectiveDate | 2026-12-29 (на сторінках «29 грудня 2026 року») | слова замовниці, передані в чаті 29.12.2026 |
