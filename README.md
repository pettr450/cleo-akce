# Cleo – akce: postup spuštění

Soukromá webová aplikace pro správu vystoupení. Běží zdarma na **GitHub Pages** (web) a **Firebase** (přihlášení a databáze, bezplatný tarif Spark). Nic se neinstaluje, vše se nastavuje v prohlížeči. Zabere to zhruba 30–45 minut.

**Co v ní je:** přehled (co nás čeká, poptávky, akce po termínu bez zaplacení, peníze za rok), kalendář, seznam akcí s filtry, detail akce s úkoly, místem a mapou, kontakty, harmonogramem, penězi, uloženými e-maily a historií změn (původní termín zůstane přeškrtnutý i s důvodem) a **Vložit e-mail**, kde Claude z konverzace založí nebo upraví akci. Dále upozornění na kolizi termínů, zdroj poptávky (Instagram, Facebook, telefon…), odkazy na dokumenty, výdaje k akci s čistým ziskem, zaškrtnutí EET u plateb na místě a export dat.

## Soubory

| Soubor | K čemu |
| --- | --- |
| `index.html`, `app.js`, `styles.css`, `icon.svg`, `manifest.webmanifest`, `robots.txt` | samotný web |
| `config.js` | **doplníte** údaje z Firebase a povolené e-maily |
| `firestore.rules` | **doplníte** povolené e-maily, vložíte do Firebase |

## Krok 1: Firebase projekt

1. console.firebase.google.com → **Vytvořit projekt** (např. `cleo-akce`), Google Analytics vypněte. Tarif nechte **Spark** (zdarma, bez karty).
2. Ozubené kolečko → **Nastavení projektu** → **Vaše aplikace** → ikona `</>` → název `Cleo akce` → Hosting nezaškrtávat.
3. Z bloku `firebaseConfig` zkopírujte `apiKey`, `authDomain`, `projectId` a `appId` do **`config.js`**.
4. V `config.js` do `ALLOWED_EMAILS` napište oba Google účty (váš a houslistčin), malými písmeny.

## Krok 2: Přihlášení

**Build → Authentication → Začít → Sign-in method → Google → zapnout → Uložit.**

## Krok 3: Databáze a zabezpečení

1. **Build → Firestore Database → Vytvořit databázi** → umístění **eur3 (Europe)** → **production mode**.
2. Záložka **Pravidla (Rules)** → smažte obsah → vložte celý soubor **`firestore.rules`** → v něm přepište oba e-maily na stejné jako v `config.js` → **Publikovat**.

Tím má do dat přístup jen těch pár e-mailů. Kdokoli jiný uvidí jen přihlašovací stránku.

## Krok 4: Web na GitHub Pages

1. Na github.com si založte účet (pokud nemáte) → **New repository** → název např. `cleo-akce` → **Public** (na bezplatném účtu Pages vyžaduje veřejný repozitář; v kódu nejsou žádná data ani hesla) → **Create**.
2. **Add file → Upload files** → přetáhněte všechny soubory ze složky (kromě README.md) → **Commit changes**.
3. **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main**, složka **/(root)** → **Save**. Za 1–2 minuty bude web na adrese `https://VASE-JMENO.github.io/cleo-akce/`.
4. Zpět ve Firebase: **Authentication → Settings → Authorized domains → Add domain** → `VASE-JMENO.github.io`.

Kdykoli později něco změníte, stačí soubor v GitHubu znovu nahrát (Add file → Upload files) a za minutu je změna online.

## Krok 5: První přihlášení a Claude

1. Otevřete adresu webu a přihlaste se Googlem.
2. Na console.anthropic.com si založte účet, v **Billing** dobijte malý kredit (5–10 $ vydrží dlouho) a v **API Keys** vytvořte klíč.
3. V aplikaci **Nastavení** → vložte klíč → Uložit. Model nechte **Sonnet 5.5** (vychází řádově do 0,50 Kč za e-mail), nebo zvolte nejlevnější Haiku.
4. V **Nastavení** si případně upravte šablonu úkolů (smlouva, záloha, harmonogram…).

## Krok 6: Na telefonu

Otevřete adresu v telefonu, přihlaste se a zvolte **Sdílet → Přidat na plochu** (iPhone) nebo **⋮ → Přidat na plochu** (Android). Data se ukládají i do telefonu, takže se aplikace otevře rychle a funguje i při slabém signálu.

## Jak se pracuje s e-maily

1. V Gmailu nebo Seznamu otevřete konverzaci s klientem, označte celý text (Ctrl+A / dlouhé podržení → Vybrat vše) a zkopírujte.
2. V aplikaci **Vložit e-mail** → vložit → případně vyberte, ke které akci patří (jinak to Claude pozná sám) → **Zpracovat**.
3. Claude ukáže tabulku „Bylo → Bude“. Odškrtněte, co nechcete, u změny termínu doplňte důvod → **Uložit**.
4. Celý e-mail se uloží k akci a změny se zapíšou do historie. Když vložíte stejnou konverzaci znovu s novými odpověďmi, doplní se jen to, co je nové.

## Záloha a export do evidence příjmů

- **Nastavení → Stáhnout zálohu všech dat** uloží vše do souboru. Udělejte to jednou za měsíc a soubor dejte na Google Disk.
- **Nastavení → Příjmy (CSV)** stáhne zálohy a zaplacené honoráře v tvaru listu „Příjmy“ v tabulce Evidence příjmů. Soubor otevřete, zkopírujte řádky bez záhlaví a vložte je do tabulky pod poslední řádek. Datum doplatku je den, kdy jste akci označili jako zaplacenou.

## Bezpečnost

- Bez přihlášení povoleným účtem nejsou vidět žádná data, chrání je pravidla přímo v databázi.
- Stránka má zakázané indexování vyhledávači (`robots.txt` a `noindex`).
- API klíč Claude je v databázi, kam mají přístup jen povolené účty. Dobíjejte malé částky, kredit tak funguje jako strop.
- Zapněte si u obou Google účtů **dvoufázové ověření**.

## Co přijde dál

- **Krok 2:** e-mail info@… přesměrovat do Gmailu a e-maily načítat automaticky (skript Google Apps Script).
- **Krok 3:** SEO veřejného webu cleo.music.eu.
