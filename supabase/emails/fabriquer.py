"""Fabrique les 5 e-mails de connexion de Closer (Supabase › Authentication › Emails › Templates).

Lancer depuis la racine du dépôt :  python3 supabase/emails/fabriquer.py
Écrit un fichier .html par e-mail dans supabase/emails/, à coller tel quel dans Supabase (onglet « Source »).

Pourquoi ce gabarit (6 déc. 2026) : l'ancien bouton était un simple lien avec du padding. Sur iPhone, son texte
passait sur deux lignes et le fond noir se coupait en deux morceaux qui débordaient. Ici :
- mise en page en tableaux (ce que tous les logiciels de messagerie lisent pareil, Outlook compris) ;
- bouton = cellule de tableau noire + lien en bloc, libellé court qui tient sur une ligne même à 320 px ;
- largeur fluide (100 %, au plus 480 px), aucun élément à largeur fixe : rien ne peut déborder ;
- lien de secours coupé n'importe où (les liens Supabase sont très longs) ;
- thème clair imposé (sinon Mail sur iPhone inverse les couleurs à sa façon en mode sombre).

Connexion par code (déc. 2026) : « Confirm signup » et « Magic Link » montrent le code à 6 chiffres ({{ .Token }}).
Dans l'appli installée sur iPhone, un lien s'ouvrirait dans Safari et non dans Closer : le code, lui, se tape dans Closer.
Supabase envoie « Confirm signup » à une adresse inconnue (le compte est créé) et « Magic Link » à un compte existant.
"""
import os

ICI = os.path.dirname(os.path.abspath(__file__))
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

def page(titre_onglet, pre, titre, texte, bouton=None, apres=None, code=None, pied=""):
    btn = ""
    if bouton:
        btn = f'''<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px">
<tr><td bgcolor="#000000" style="border-radius:14px;background:#000000">
<a href="{{{{ .ConfirmationURL }}}}" target="_blank" style="display:block;padding:15px 24px;font-family:{FONT};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:14px;text-align:center">{bouton}</a>
</td></tr></table>'''
    if code:
        # le code d'abord (il se tape dans Closer, même installé sur iPhone), le bouton en second
        btn = f'''<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px">
<tr><td bgcolor="#f2f3f5" style="border-radius:14px;background:#f2f3f5;padding:14px 22px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:28px;line-height:32px;font-weight:700;letter-spacing:6px;color:#000000">{{{{ .Token }}}}</td></tr></table>''' + ('\n<p style="margin:16px 0 6px;font-family:' + FONT + ';font-size:14px;line-height:20px;color:#6b6f76">Ou touche ce bouton&nbsp;:</p>\n' + btn if bouton else '')
    secours = ""
    if bouton:
        secours = f'''<p style="margin:20px 0 0;font-family:{FONT};font-size:13px;line-height:19px;color:#6b6f76">Le bouton ne marche pas&nbsp;? Copie ce lien dans ton navigateur&nbsp;:<br>
<a href="{{{{ .ConfirmationURL }}}}" target="_blank" style="color:#6b6f76;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere">{{{{ .ConfirmationURL }}}}</a></p>'''
    suite = f'<p style="margin:16px 0 0;font-family:{FONT};font-size:16px;line-height:24px;color:#111111">{apres}</p>' if apres else ""
    return f'''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<meta name="x-apple-disable-message-reformatting">
<title>{titre_onglet}</title>
</head>
<body style="margin:0;padding:0;background:#f2f3f5;-webkit-text-size-adjust:100%;text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f2f3f5">{pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f2f3f5" style="background:#f2f3f5">
<tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;width:100%">
<tr><td style="padding:0 8px 14px;font-family:{FONT};font-size:22px;line-height:26px;font-weight:800;letter-spacing:-0.5px;color:#000000">Closer</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:22px;padding:28px 24px">
<h1 style="margin:0 0 12px;font-family:{FONT};font-size:24px;line-height:30px;font-weight:800;letter-spacing:-0.5px;color:#000000">{titre}</h1>
<p style="margin:0 0 16px;font-family:{FONT};font-size:16px;line-height:24px;color:#111111">{texte}</p>
{btn}
{suite}
{secours}
</td></tr>
<tr><td style="padding:16px 8px 0;font-family:{FONT};font-size:13px;line-height:19px;color:#6b6f76">{pied}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
'''

EMAILS = {
    'mot-de-passe-oublie.html': page(
        "Nouveau mot de passe", "Choisis un nouveau mot de passe pour ton compte Closer.",
        "Nouveau mot de passe",
        "Tu as demandé à changer ton mot de passe Closer. Touche le bouton pour en choisir un nouveau.",
        bouton="Choisir mon mot de passe",
        apres="Ensuite, connecte-toi dans Closer avec ce nouveau mot de passe.",
        pied="Ce n'est pas toi&nbsp;? Ignore cet e-mail&nbsp;: ton mot de passe actuel reste valable."),
    'confirmation.html': page(
        "Bienvenue dans Closer", "Ton code pour activer ton compte Closer : {{ .Token }}",
        "Bienvenue dans Closer",
        "Plus qu'une étape&nbsp;: saisis ce code dans Closer pour activer ton compte et retrouver tes éléments sur tous tes appareils.",
        bouton="Confirmer mon adresse", code=True,
        pied="Tu n'as pas créé de compte Closer&nbsp;? Ignore cet e-mail, rien ne sera activé."),
    'lien-magique.html': page(
        "Ton code Closer", "Ton code de connexion à Closer : {{ .Token }}",
        "Ton code de connexion",
        "Saisis ce code dans Closer pour te connecter. Il ne sert qu'une fois et expire au bout d'une heure.",
        code=True, bouton="Me connecter",
        pied="Tu n'as pas demandé à te connecter&nbsp;? Ignore cet e-mail&nbsp;: personne ne peut entrer sans ce code."),
    'changement-adresse.html': page(
        "Confirme ta nouvelle adresse", "Confirme ta nouvelle adresse e-mail pour Closer.",
        "Nouvelle adresse e-mail",
        "Tu as demandé à utiliser <b>{{ .NewEmail }}</b> pour ton compte Closer. Touche le bouton pour confirmer ce changement.",
        bouton="Confirmer l'adresse",
        pied="Ce n'est pas toi&nbsp;? Ignore cet e-mail&nbsp;: ton adresse actuelle reste inchangée."),
    'code.html': page(
        "Ton code Closer", "Ton code de confirmation Closer.",
        "Ton code de confirmation",
        "Saisis ce code dans Closer pour confirmer qu'il s'agit bien de toi.",
        code=True,
        pied="Ce n'est pas toi&nbsp;? Ignore cet e-mail et change ton mot de passe par précaution."),
}

if __name__ == '__main__':
    for nom, html in EMAILS.items():
        with open(os.path.join(ICI, nom), 'w', encoding='utf-8') as f:
            f.write(html)
        print('écrit', nom)
