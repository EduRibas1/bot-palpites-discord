import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { LIMITS } from './logic.js';

const idOption = (opt) => opt
  .setName('id')
  .setDescription('Número do palpite (padrão: o mais recente)')
  .setMinValue(1);

const palpite = new SlashCommandBuilder()
  .setName('palpite')
  .setDescription('Gerencia os palpites da live (só staff)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .setDMPermission(false)
  .addSubcommand((sub) => sub
    .setName('criar')
    .setDescription('Cria um palpite novo no canal de palpites')
    .addStringOption((o) => o
      .setName('pergunta')
      .setDescription('A pergunta do palpite')
      .setMinLength(LIMITS.questionMin)
      .setMaxLength(LIMITS.questionMax)
      .setRequired(true))
    .addStringOption((o) => o
      .setName('opcoes')
      .setDescription('De 2 a 5 opções separadas por ; (ex.: Sim; Não)')
      .setRequired(true))
    .addIntegerOption((o) => o
      .setName('fecha_em_minutos')
      .setDescription('Fecha sozinho depois de X minutos (opcional)')
      .setMinValue(LIMITS.closeMinutesMin)
      .setMaxValue(LIMITS.closeMinutesMax)))
  .addSubcommand((sub) => sub
    .setName('fechar')
    .setDescription('Encerra a votação de um palpite')
    .addIntegerOption(idOption))
  .addSubcommand((sub) => sub
    .setName('resultado')
    .setDescription('Informa a resposta certa e distribui os pontos')
    .addIntegerOption((o) => o
      .setName('opcao')
      .setDescription('Número da opção certa (1 a 5)')
      .setMinValue(1)
      .setMaxValue(LIMITS.optionsMax)
      .setRequired(true))
    .addIntegerOption(idOption))
  .addSubcommand((sub) => sub
    .setName('cancelar')
    .setDescription('Cancela um palpite sem dar pontos')
    .addIntegerOption(idOption));

const ranking = new SlashCommandBuilder()
  .setName('ranking')
  .setDescription('Mostra o ranking dos palpites do mês')
  .addStringOption((o) => o
    .setName('mes')
    .setDescription('Mês no formato MM/AAAA (padrão: mês atual)')
    .setMaxLength(7));

const meuspontos = new SlashCommandBuilder()
  .setName('meuspontos')
  .setDescription('Mostra seus pontos e sua posição no mês');

export const commandDefinitions = [palpite, ranking, meuspontos].map((c) => c.toJSON());
