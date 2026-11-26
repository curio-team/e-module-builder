---
sort: 4
title: Extra tests (meta)
goal: je ziet extra mogelijkheden van de testbed omgeving
accent: primary
summary: Dit is hier om extra mogelijkheden van de testbed omgeving te testen. Het is geen onderdeel van de cursus.
leeruitkomsten:
  - "Ik kan extra mogelijkheden van de testbed omgeving gebruiken"
---

## Test veel paragrafen 'Waarom een database?'

Een database is een plek waar we gegevens zo kunnen opslaan dat we ze later gemakkelijk en snel terug kunnen vinden. Een applicatie moet gegevens namelijk ook nog kennen nadat de gebruiker de pagina heeft gesloten. Denk bijvoorbeeld aan accounts, bestellingen, berichten of de voorraad van een webshop. Als deze gegevens alleen tijdelijk in een PHP-variabele zouden staan, waren ze na iedere page refresh weer verdwenen.

Je zou gegevens ook in een normaal tekstbestand kunnen bewaren. Dat lijkt in het begin eenvoudiger, maar wordt al snel onhandig. Een database heeft ten opzichte van zo'n bestand een aantal belangrijke voordelen: de gegevens zijn efficiënt te doorzoeken met complexe query's, applicaties kunnen de gegevens snel gebruiken en meerdere gebruikers of applicaties kunnen dezelfde gegevens benaderen.

Daar staat tegenover dat een database wat meer voorbereiding vraagt. Je moet vooraf nadenken over de vorm van de gegevens. Je kunt niet zomaar alles door elkaar opslaan zoals in een los tekstbestand. Juist die vaste structuur maakt de database later betrouwbaar en goed doorzoekbaar. In deze module gebruiken we **MySQL**, een relationele databaseserver.

In een hiërarchie staan sommige onderdelen boven andere onderdelen. Bij een database is die volgorde belangrijk, omdat woorden als _server_, _database_ en _tabel_ in het dagelijks taalgebruik soms door elkaar worden gehaald. De hiërarchie is:

1. de MySQL-**server** draait op je computer;
2. de server bevat één of meer **databases**;
3. een database bevat **tabellen**;
4. een tabel heeft **kolommen** en **rijen**;
5. één **cel** is de waarde van één kolom in één rij.

De MySQL-server is dus het programma dat verbindingen ontvangt en alle databases en gebruikers bijhoudt. Het is gebruikelijk om voor iedere applicatie een eigen database te gebruiken. Eén applicatie heeft vervolgens vaak meerdere tabellen nodig. Een webshop kan bijvoorbeeld tabellen hebben voor `producten`, `klanten` en `bestellingen`.

## Test sub-lists

Hier een lijst met een sublijst:

<x-callout type="tip">

1. Item 1
2. Item 2
   1. Subitem 2.1
   2. Subitem 2.2
3. Item 3

</x-callout>

Hier een lijst met een sublijst, die een sublijst heeft:

1. Item 1
2. Item 2
   1. Subitem 2.1
      1. Subsubitem 2.1.1
      2. Subsubitem 2.1.2
   2. Subitem 2.2
3. Item 3

Hier lijsten met witregels ertussen en code-block:

1. Item 1

2. De CSS:

    ```css
    .parent {
      display: grid;
      grid-template-columns: 1fr 2fr 1fr;
      gap: 16px;
    }
    ```

3. En hier een sublijst:

   1. Subitem 3.1

      ```css
      .child {
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: subgrid; /* erft de drie kolommen van .parent */
      }
      ```
  
   2. Subitem 3.2

4. Hier wat HTML

    ```html
    <div class="parent">
      <div class="child">Child 1</div>
      <div class="child">Child 2</div>
      <div class="child">Child 3</div>
    </div>
    ```

## Alle callout types

<x-callout type="tip">

Dit is een tip.

</x-callout>

<x-callout type="warning">

Dit is een waarschuwing.

</x-callout>

<x-callout type="danger">

Dit is een gevaar.

</x-callout>

<x-callout type="info">

Dit is informatie.

</x-callout>

<x-callout type="note">

Dit is een opmerking.

</x-callout>

## Showing browser output

This browser component can be used to show the output of a browser, for example, `var_dump` output:

<x-browser>
  ```txt
  array(3) {
    [0]=>
    string(5) "apple"
    [1]=>
    string(6) "banana"
    [2]=>
    string(6) "cherry"
  }
  ```
</x-browser>

<x-browser>
  Dit is een browser met enkel tekst.
</x-browser>

## Testing readability of code symbols

Here's inline `==`, `!=`, `<=`, `>=`, `+`, `-`, `*`, `/`, `%`, `&`, `|`, `^`, `~`, `<<`, and `>>` symbols.

Here's them in a code block:

```js
if (a == b) {
  console.log("Equal");
} else if (a != b) {
  console.log("Not equal");
}
if (a <= b) {
  console.log("Less than or equal");
} else if (a >= b) {
  console.log("Greater than or equal");
}
let sum = a + b;
let difference = a - b;
let product = a * b;
let quotient = a / b;
let remainder = a % b;
let and = a & b;
let or = a | b;
let xor = a ^ b;
let not = ~a;
let leftShift = a << 2;
let rightShift = a >> 2;
```

## Woordzoeker

<x-woordzoeker>
words:
  - gridarea
  - template
  - gap
  - column
  - row
</x-woordzoeker>

## Hints (stapsgewijs onthullen)

<x-hints>
intro: Elke hint zit achter een *houd ingedrukt*-knop en blijft op slot tot de vorige is geopend.
hints:
  - title: Denk eerst zelf na
    body: Wat weet je al? Welk stukje snap je nog niet precies?
  - Zonder titel — dit is de korte vorm waarbij alleen de tekst wordt opgegeven.
  - title: Met opmaak
    body: |
      Hints ondersteunen **markdown**: lijsten, `code`, en
      [links naar theorie](/pages/extra-theorie.html).
</x-hints>

## setTimeout — één keer, na een vertraging

`setTimeout` voert een functie **één keer** uit, nadat een aantal milliseconden is
verstreken. Het blokkeert de rest van je code niet — JavaScript gaat gewoon verder
en voert de functie pas later uit.

```js
setTimeout(() => {
  console.log("Drie seconden zijn voorbij!");
}, 3000);

console.log("Dit wordt meteen getoond, nog vóór de melding hierboven.");
```

`setTimeout` geeft een **id** terug. Die heb je nodig als je de timeout wilt
annuleren vóórdat hij afgaat, met `clearTimeout(id)`.

## 3.8 Gegevens in een ListView tonen

In de DevCitySim-opdracht eerder in dit hoofdstuk hebben we gegevens uit de database getoond in een `TextBox`. Dat is niet netjes en beperkt ons in hoe we onze data tonen. We willen een mooie lijst waarin we ieder item een eigen stijl kunnen geven.

1. Pak de code van DevCitySim er opnieuw bij.
2. Verwijder in de `MainWindow.xaml` de `TextBox` én de `StackPanel`.
3. Voeg deze `ListView` toe:

   ![ListView met een DataTemplate voor Citizen](/hoofdstuk3/assets/img068.png)

   **Let op:** om als datatype de klasse 'Citizen' te gebruiken, moeten we bovenin de `MainWindow` de **`DevCitySim.Data`-namespace** toevoegen:

   ![xmlns-verwijzing naar de Data-namespace toevoegen](/hoofdstuk3/assets/img069.png)

   _We geven in dit voorbeeld de naam 'localData', maar je mag die namespaceverwijzing noemen wat je wilt, zolang je dezelfde naam gebruikt bij `x:DataType` van de DataTemplate._
4. Verwijder in de code-behind (`MainWindow.xaml.cs`) het deel dat met de `TextBox` te maken heeft.
5. Spreek de aangemaakte `ListView` aan en stel de `ItemsSource`-eigenschap in op de `DbSet` met alle bewoners:

   ![ItemsSource van de ListView instellen op de citizens](/hoofdstuk3/assets/img070.png)
6. Na opstarten is dit het resultaat:

   ![De bewoners getoond in een ListView](/hoofdstuk3/assets/img071.png)
7. Probeer de XAML zelf uit te breiden zodat je ook een `TextBlock` hebt om de `Job`-eigenschap in te tonen.

<x-koppelvraag>
prompt: "Welke gebruiker hoort deze taak uit te voeren: de beperkte app-gebruiker of de beheerder?"
pairs:
  - left: Een game toevoegen vanuit de applicatie
    right: App-gebruiker
  - left: Een kolom toevoegen met Update-Database
    right: Beheerder
  - left: Een game bijwerken vanuit de applicatie
    right: App-gebruiker
  - left: Een back-up maken door alle tabellen te exporteren
    right: Beheerder
</x-koppelvraag>

## Test Mermaid-diagram

Een ERD in Mermaid wordt in de browser getekend:

```mermaid
erDiagram
    users ||--o{ recipes : schrijft
    recipes ||--o{ steps : heeft

    users {
        bigint id PK
        string email UK
    }
    recipes {
        bigint id PK
        bigint user_id FK
        string title "mag <b>niet</b> leeg"
    }
    steps {
        bigint id PK
        bigint recipe_id FK
    }
```

Een flowchart werkt ook:

```mermaid
flowchart LR
    A[Verzoek] --> B{Ingelogd?}
    B -- ja --> C[Controller]
    B -- nee --> D[Inlogpagina]
```
