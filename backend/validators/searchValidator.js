const searchValidator = {
  city: {
    required: true,
    type: "string",
    minLength: 2,
    maxLength: 80,
  },
  type: {
    required: true,
    type: "string",
    minLength: 2,
    maxLength: 30,
    pattern: /^[A-Za-z_ ]+$/,
  },
};

module.exports = searchValidator;
