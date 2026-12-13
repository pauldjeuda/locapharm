# Modèles de demande d'autorisation

À envoyer par l'éditeur, sur papier à en-tête, avant toute publication de gardes ou de données issues d'un tiers. Les noms, dates et coordonnées entre crochets sont à compléter par l'éditeur ; rien n'est pré-rempli.

## Lettre type (ordre ou syndicat de pharmaciens)

Objet : autorisation de publication des tours de garde des pharmacies de [ville]

[Lieu, date]

Madame, Monsieur,

Locapharm est une application mobile gratuite, sans compte ni publicité, qui aide le public à trouver une pharmacie à Douala et à Yaoundé et à l'appeler. Nous souhaitons y afficher les tours de garde que vous établissez, avec mention de votre organisme comme source et de la date de mise à jour.

Nous sollicitons votre accord écrit pour : (1) reproduire la liste des pharmacies de garde pour la période [dates] ; (2) la mettre à jour à chaque nouvelle liste que vous nous transmettez ; (3) la retirer sans délai sur simple demande.

L'application invite toujours l'utilisateur à appeler avant de se déplacer. Nous restons à votre disposition pour toute précision.

[Nom, fonction, éditeur, courriel, téléphone]

## Référence à consigner

Dans `data/duty/*.json`, le champ `source.authorization` doit contenir la référence de la réponse écrite (date et numéro). Sans elle, la validation échoue et rien n'est publié.
