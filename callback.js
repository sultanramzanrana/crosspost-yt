(function(){var q=new URLSearchParams(window.location.search);
if(q.get("code")&&q.get("state")){window.location.replace("https://crosspost96-connector.sultanramzanrana.workers.dev/auth/tiktok/callback?code="+encodeURIComponent(q.get("code"))+"&state="+encodeURIComponent(q.get("state")));}
else if(q.get("error")){window.location.replace("https://crosspost96-connector.sultanramzanrana.workers.dev/auth/tiktok/callback?error="+encodeURIComponent(q.get("error"))+"&error_description="+encodeURIComponent(q.get("error_description")||""));}
else{document.getElementById("cb-msg").textContent="No authorization code received. Return to CrossPost96 and connect again.";}})();

