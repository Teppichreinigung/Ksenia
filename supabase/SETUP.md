# Supabase einrichten

Anfragen, Verfügbarkeiten, Preise, Website-Modus und Zugriffsrollen liegen in Supabase. Die bisherige E-Mail-Benachrichtigung bleibt über Formspark bestehen; Formspark erhält nur die Anfrage zur Benachrichtigung. Der Browser verwendet ausschließlich Projekt-URL und Publishable/anon Key. Den `service_role`-Key niemals in diese Website oder ein öffentliches Repository eintragen.

1. Supabase-Projekt erstellen, öffentliche Registrierung deaktivieren und Authentifizierung mit E-Mail/Passwort aktivieren. E-Mail-Bestätigung eingeschaltet lassen.
2. Beide Migrationen in Reihenfolge ausführen: zuerst `supabase/migrations/20261202223000_initial_schema.sql`, danach `supabase/migrations/20261202231300_customer_directory_and_access_controls.sql`. Alternativ mit Supabase CLI veröffentlichen.
3. Die Funktion `invite-manager` deployen. Sie nutzt die serverseitigen Supabase-Umgebungsvariablen; der Service-Role-Key gehört nur in Supabase.
4. In Authentication → URL Configuration `https://teppichreinigung.github.io/Ksenia/` als Site URL eintragen und `https://teppichreinigung.github.io/Ksenia/admin.html` sowie `https://teppichreinigung.github.io/Ksenia/admin/` als Redirect-URLs erlauben. Zusätzlich `https://teppichreinigung.github.io/Ksenia/admin.html?password_setup=1` als Redirect-URL erlauben. Einladungs- und Passwortlinks führen zum Passwortformular; Callback-Links, die auf die Startseite zurückkehren, werden dorthin weitergeleitet.
5. Den Admin in Authentication → Users per Einladungs-E-Mail anlegen. Sobald das Konto bestätigt ist, die User-ID aus Supabase Auth in diese SQL-Abfrage einsetzen, um den ersten Adminzugang einzurichten:

   ```sql
   insert into public.admin_users (user_id, email, role)
   select id, lower(email), 'admin'
   from auth.users
   where id = 'USER-ID-AUS-SUPABASE-AUTH';
   ```

   Danach kann sich der Admin unter `/admin.html` anmelden und den Besitzerzugang einladen. Keine Passwörter oder Service-Role-Keys in Dateien oder GitHub speichern.
6. Einen SMTP-Anbieter für Auth-Einladungen und Passwort-Links einrichten. Ohne SMTP kann Supabase Einladungen im Projekt-Dashboard protokollieren, aber nicht zuverlässig an Teammitglieder zustellen.
7. Projekt-URL und Publishable/anon Key in `supabase-config.js` eintragen. Admin und Besitzerin melden sich gemeinsam unter `/admin.html` an. Beide können Termine, Kundendaten, Verfügbarkeiten, Preise und Einnahmen verwalten. Nur der Admin kann Benutzer einladen und Wartungs- oder Countdown-Modus aktivieren. Die Buchungsanfrage erfasst Vor- und Nachname getrennt; die Kundennummer wird beim ersten Auftrag automatisch erstellt.

Für Deployments mit Supabase CLI:

```sh
supabase login
supabase link --project-ref DEINE_PROJEKT_ID
supabase db push
supabase functions deploy invite-manager
```

Wartungsmodus und Countdown leiten Besucher im Browser um. GitHub Pages ist statisches Hosting; es kann damit keine serverseitige Zugriffssperre oder echte Wartungs-Antwort bereitstellen.
