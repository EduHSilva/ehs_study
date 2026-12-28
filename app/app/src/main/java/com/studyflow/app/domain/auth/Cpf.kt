package com.studyflow.app.domain.auth

/**
 * Normalização, máscara e validação de CPF (11 dígitos). O backend continua sendo a fonte
 * da verdade (dígitos, unicidade e mensagens); aqui só evitamos enviar um CPF inválido.
 */
object Cpf {
    private const val LENGTH = 11

    fun digits(value: String): String = value.filter(Char::isDigit).take(LENGTH)

    /** Máscara pt-BR progressiva: 000.000.000-00. */
    fun format(value: String): String {
        val digits = digits(value)
        val builder = StringBuilder()
        digits.forEachIndexed { index, char ->
            if (index == 3 || index == 6) builder.append('.')
            if (index == 9) builder.append('-')
            builder.append(char)
        }
        return builder.toString()
    }

    /** Mascara para exibição fora do admin: xxx.xxx.000-00. */
    fun mask(value: String): String {
        val digits = digits(value)
        if (digits.length != LENGTH) return "—"
        return "xxx.xxx.${digits.substring(6, 9)}-${digits.substring(9, 11)}"
    }

    fun isValid(value: String): Boolean {
        val digits = digits(value)
        if (digits.length != LENGTH) return false
        if (digits.all { it == digits[0] }) return false

        fun checkDigit(length: Int): Int {
            var sum = 0
            for (index in 0 until length) {
                sum += digits[index].digitToInt() * (length + 1 - index)
            }
            val remainder = (sum * 10) % 11
            return if (remainder == 10) 0 else remainder
        }

        return checkDigit(9) == digits[9].digitToInt() && checkDigit(10) == digits[10].digitToInt()
    }
}
