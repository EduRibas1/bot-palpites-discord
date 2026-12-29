-- Liga o bot dos Palpites junto com o OBS e desliga quando o OBS fecha.
local obs = obslua

local function pasta_do_bot()
  local p = script_path():gsub("/", "\\")
  return (p:gsub("\\+$", ""))
end

function script_description()
  return "Liga o bot dos Palpites da Live (escondido) quando o OBS abre e desliga quando o OBS fecha. " ..
         "O registro fica em data\\bot.log, dentro da pasta do bot."
end

function script_load(settings)
  local vbs = pasta_do_bot() .. "\\ligar-bot-oculto.vbs"
  os.execute('start "" wscript.exe "' .. vbs .. '"')
end

function script_unload()
  local arquivo = pasta_do_bot() .. "\\data\\bot.pid"
  local f = io.open(arquivo, "r")
  if not f then return end
  local conteudo = f:read("*a")
  f:close()
  local pid = tonumber((conteudo or ""):match("%d+"))
  if pid then
    os.execute("taskkill /PID " .. pid .. " /T /F >nul 2>&1")
  end
  os.remove(arquivo)
end
